import { createHash } from 'node:crypto';
import api, { route } from '@forge/api';
import type Resolver from '@forge/resolver';
import { onlyVisible, visiblePageIds } from '../shared/access';
import { adfToBlocks } from '../shared/adf';
import { getConflictReport, getDecision, getSettings, listDecisions, saveConflictReport, saveDecision, takeBackgroundScan } from '../shared/store';
import type { ConflictReport, Decision, IssueLink } from '../shared/types';
import { checkText } from './check';

interface IssueRef {
  id: string;
  key: string;
}

type Req<T> = { payload: T; context: { accountId?: string; extension?: { issue?: Partial<IssueRef> } } };

const OUTCOMES: IssueLink['outcome'][] = ['Acknowledged', 'Change proposed'];

export function issueText(fields: { summary?: unknown; description?: unknown }): string {
  const summary = typeof fields.summary === 'string' ? fields.summary : '';
  const description = fields.description ? adfToBlocks(fields.description as never).map((b) => b.text).join('\n') : '';
  return [summary, description].filter(Boolean).join('\n');
}

/** Project key from the event payload, else the prefix of the work item key (ORB-17 -> ORB). */
const projectKeyOf = (issue: { key?: string; fields?: { project?: { key?: string } } }) =>
  issue.fields?.project?.key ?? (issue.key ?? '').replace(/-\d+$/, '');

const isListed = (projectKey: string, listed: string[]) => !listed.length || listed.includes(projectKey);

const NOTE_MAX = 500;

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex');

async function fetchIssueText(issueId: string, as: 'app' | 'user'): Promise<string> {
  const client = as === 'app' ? api.asApp() : api.asUser();
  const res = await client.requestJira(route`/rest/api/3/issue/${issueId}?fields=summary,description`);
  if (!res.ok) throw new Error(`Work item could not be read (${res.status})`);
  const body = (await res.json()) as { fields?: { summary?: unknown; description?: unknown } };
  return issueText(body.fields ?? {});
}

/** A stored report is current only if the work text is unchanged and no decision changed after it was made. */
const isCurrent = (stored: ConflictReport | undefined, text: string, all: Decision[]): stored is ConflictReport =>
  !!stored && stored.textHash === hashOf(text) && all.every((d) => d.updatedAt <= stored.checkedAt);

async function buildReport(issue: IssueRef, text: string, all: Decision[]): Promise<ConflictReport> {
  const report: ConflictReport = {
    issueId: issue.id,
    issueKey: issue.key,
    checkedAt: new Date().toISOString(),
    textHash: hashOf(text),
    findings: await checkText(text, all),
  };
  await saveConflictReport(report);
  return report;
}

function issueFrom(context: Req<unknown>['context']): IssueRef {
  const issue = context.extension?.issue;
  if (!issue?.id || !issue.key) throw new Error('Open this panel from a Jira work item');
  return { id: String(issue.id), key: String(issue.key) };
}

/** True when the work names the set-aside option: its full name, or its leading name word (e.g. "MongoDB" in "MongoDB for the order table"). */
export function proposes(workQuote: string, option: string): boolean {
  const work = workQuote.toLowerCase();
  const name = option.toLowerCase().trim();
  const head = name.split(/[\s,(]/)[0];
  return !!name && (work.includes(name) || (head.length >= 4 && new RegExp(`\\b${head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(work)));
}

async function panelReport(context: Req<unknown>['context'], force: boolean) {
  const issue = issueFrom(context);
  const settings = await getSettings();
  const projectKey = projectKeyOf(issue);
  if (!isListed(projectKey, settings.jiraProjectKeys)) return { disabled: true as const, projectKey };
  // Read as the user so someone who cannot see the work item gets nothing back.
  const text = await fetchIssueText(issue.id, 'user');
  const stored = await getConflictReport(issue.id);
  const all = await listDecisions();
  const fresh = isCurrent(stored, text, all);
  // "Check again" on unchanged text within a minute reuses the report, so repeated clicks cost no model calls.
  const recent = fresh && Date.now() - Date.parse(stored.checkedAt) < 60_000;
  const report = fresh && (!force || recent) ? stored : await buildReport(issue, text, all);
  const accepted = all.filter((d) => d.status === 'Accepted');
  // One access check covers both lists; counting only visible decisions keeps hidden ones from showing up even as a number.
  const visible = await visiblePageIds([...accepted, ...report.findings].map((x) => x.evidence.pageId));
  const responses: Record<string, Pick<IssueLink, 'outcome' | 'at' | 'note'>> = {};
  // The stored report is shared by every viewer and was built from all decisions, so the model's free-text reason is
  // replaced by stored decision text the viewer is allowed to see.
  const findings = report.findings
    .filter((f) => visible.has(f.evidence.pageId))
    .map((f) => {
      const d = all.find((x) => x.id === f.decisionId);
      const link = d?.links.find((l) => l.issueKey === issue.key);
      if (link) responses[f.decisionId] = { outcome: link.outcome, at: link.at, ...(link.note && { note: link.note }) };
      const setAside = d?.alternatives.find((a) => proposes(f.workQuote, a.option));
      return { ...f, reason: '', statement: d?.statement, ...(setAside && { setAside }) };
    });
  return {
    report: { ...report, findings },
    threshold: settings.conflictThreshold,
    checkedDecisions: accepted.filter((d) => visible.has(d.evidence.pageId)).length,
    responses,
  };
}

export function defineConflict(resolver: Resolver) {
  resolver.define('conflict.getReport', async ({ context }: Req<unknown>) => panelReport(context, false));

  resolver.define('conflict.recheck', async ({ context }: Req<unknown>) => panelReport(context, true));

  resolver.define(
    'conflict.respond',
    async ({ payload, context }: Req<{ decisionId?: unknown; outcome?: unknown; note?: unknown }>) => {
      const issue = issueFrom(context);
      const outcome = OUTCOMES.find((o) => o === payload?.outcome);
      if (!outcome) throw new Error('Outcome must be Acknowledged or Change proposed');
      const id = typeof payload.decisionId === 'string' && /^DT-\d{3,}$/.test(payload.decisionId) ? payload.decisionId : '';
      const d = id ? await getDecision(id) : undefined;
      if (!d || !(await onlyVisible([d])).length) throw new Error('Decision not found');
      const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, NOTE_MAX) : '';
      const link: IssueLink = { issueKey: issue.key, outcome, by: context.accountId ?? 'unknown', at: new Date().toISOString() };
      if (note) link.note = note;
      d.links = [...d.links.filter((l) => l.issueKey !== issue.key), link];
      // updatedAt stays: a response does not change what is checked, so stored reports remain valid and cost no model calls.
      await saveDecision(d);
      // Only this work item's link goes back; the others can name work items the caller cannot see.
      return { ...d, links: [link] };
    },
  );
}

/** Jira created/updated trigger: keeps a stored report fresh so the panel opens instantly. */
export async function onIssueEvent(event: { selfGenerated?: boolean; issue?: Partial<IssueRef> & { fields?: { project?: { key?: string } } } }) {
  if (event?.selfGenerated) return;
  const id = event?.issue?.id;
  const key = event?.issue?.key;
  if (!id || !key) return;
  try {
    if (!isListed(projectKeyOf(event.issue ?? {}), (await getSettings()).jiraProjectKeys)) return;
    const text = await fetchIssueText(String(id), 'app');
    const [stored, all] = [await getConflictReport(String(id)), await listDecisions()];
    if (isCurrent(stored, text, all)) return;
    if (!(await takeBackgroundScan())) return console.warn('Conflict check skipped: daily background scan budget used up');
    await buildReport({ id: String(id), key: String(key) }, text, all);
  } catch (e) {
    // Swallow so Forge does not retry a failing model call forever; never log the issue text.
    // Error messages can quote model or issue text, so only the error type is logged.
    console.error(`Conflict check failed for ${key}: ${e instanceof Error ? e.name : 'Error'}`);
  }
}

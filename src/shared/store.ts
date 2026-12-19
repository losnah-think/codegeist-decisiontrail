import { kvs, WhereConditions } from '@forge/kvs';
import { DEFAULT_SETTINGS, type ConflictReport, type Decision, type InboxEntry, type Settings } from './types';

const DECISION = 'decision:';
const CONFLICT = 'conflict:';
const INBOX = 'inbox:';

export async function nextDecisionId(): Promise<string> {
  // shortcut: read-then-write counter, skipping ids already taken; two confirms in the same instant can still race, move to a Custom Entity Store conditional write if teams confirm in parallel
  let n = (await kvs.get<number>('seq:decision')) ?? 0;
  let id: string;
  do id = `DT-${String(++n).padStart(3, '0')}`;
  while (await kvs.get(DECISION + id));
  await kvs.set('seq:decision', n);
  return id;
}

export const getDecision = (id: string) => kvs.get<Decision>(DECISION + id);
export const saveDecision = (d: Decision) => kvs.set(DECISION + d.id, d);

async function listPrefix<T>(prefix: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) query = query.cursor(cursor);
    const page = await query.getMany<T>();
    out.push(...page.results.map((r) => r.value));
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

export async function listDecisions(): Promise<Decision[]> {
  return (await listPrefix<Decision>(DECISION)).sort((a, b) => a.id.localeCompare(b.id));
}

export const getConflictReport = (issueId: string) => kvs.get<ConflictReport>(CONFLICT + issueId);
export const saveConflictReport = (r: ConflictReport) => kvs.set(CONFLICT + r.issueId, r);

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...((await kvs.get<Partial<Settings>>('settings')) ?? {}) };
}
export const saveSettings = (s: Settings) => kvs.set('settings', s);

export const getInbox = (pageId: string) => kvs.get<InboxEntry>(INBOX + pageId);
export const saveInbox = (e: InboxEntry) => kvs.set(INBOX + e.pageId, e);
export const deleteInbox = (pageId: string) => kvs.delete(INBOX + pageId);
export const listInbox = () => listPrefix<InboxEntry>(INBOX);

/** Time of the last complete personal data report to Atlassian. */
export const getLastPrivacyReport = () => kvs.get<string>('privacy:lastReportAt');
export const saveLastPrivacyReport = (at: string) => kvs.set('privacy:lastReportAt', at);

/** Model calls that run with nobody present (page and issue triggers) per UTC day, across the whole site. */
export const DAILY_BACKGROUND_SCANS = 300;

/**
 * Takes one background scan from today's budget, false when it is used up. Bounds the cost a burst of page or issue edits can cause.
 * shortcut: read-then-write, so parallel triggers can overshoot by a few; fine for a cost cap.
 */
export async function takeBackgroundScan(): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const budget = await kvs.get<{ day: string; used: number }>('budget:background');
  const used = budget?.day === day ? budget.used : 0;
  if (used >= DAILY_BACKGROUND_SCANS) return false;
  await kvs.set('budget:background', { day, used: used + 1 });
  return true;
}

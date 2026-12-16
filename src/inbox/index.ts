import type Resolver from '@forge/resolver';
import type { Request } from '@forge/resolver';
import { extractCandidates, fetchPage, saveConfirmed } from '../extract';
import { requireEditable, visiblePageIds } from '../shared/access';
import { textContains } from '../shared/evidence';
import { getInbox, getSettings, listDecisions, listInbox, saveInbox, takeBackgroundScan } from '../shared/store';
import type { Candidate, Decision, InboxEntry as SharedEntry } from '../shared/types';

const COOL_DOWN_MS = 10 * 60_000;
const MIN_BLOCKS = 3;
const MAX_DISMISSED = 200;

/** Dismissed quotes (normalised) survive rescans, so a new page version does not suggest them again. */
type InboxEntry = SharedEntry & { dismissed?: string[] };

interface PageEvent {
  selfGenerated?: boolean;
  content?: {
    id?: string | number;
    type?: string;
    status?: string;
    title?: string;
    space?: { key?: string };
    version?: { number?: number };
  };
}

const sameQuote = (a: string, b: string) => textContains(a, b) || textContains(b, a);
const normalise = (q: string) => q.replace(/\s+/g, ' ').trim().toLowerCase();

/** Confluence page created/updated trigger: scans pages in watched spaces once per version, no user present. */
export async function onPageEvent(event: PageEvent) {
  try {
    const c = event?.content;
    if (event?.selfGenerated || !c?.id || (c.type && c.type !== 'page') || (c.status && c.status !== 'current')) return;
    const version = Number(c.version?.number);
    const spaceKey = c.space?.key;
    if (!Number.isFinite(version) || !spaceKey) return;

    const settings = await getSettings();
    if (!settings.autoDetect || !settings.watchedSpaceKeys.includes(spaceKey)) return;

    const pageId = String(c.id);
    const prev = (await getInbox(pageId)) as InboxEntry | undefined;
    if (prev && prev.pageVersion >= version) return;
    // shortcut: edits inside the window wait for the next publish
    if (prev && Date.now() - Date.parse(prev.detectedAt) < COOL_DOWN_MS) return;

    const entry: InboxEntry = { pageId, pageTitle: c.title ?? '', spaceKey, pageVersion: version, detectedAt: new Date().toISOString(), candidates: prev?.candidates ?? [], ...(prev?.dismissed && { dismissed: prev.dismissed }) };
    // Claim the version before the model call, so a burst of events for one page costs one scan.
    await saveInbox(entry);

    const { title, blocks } = await fetchPage(pageId, 'app');
    let candidates: Candidate[] = [];
    if (blocks.length >= MIN_BLOCKS) {
      // Earlier suggestions stay; the next edit after the budget resets scans again.
      if (!(await takeBackgroundScan())) return console.warn('Inbox scan skipped: daily background scan budget used up');
      // No decisions go to the model: nobody specific reads this result, and hidden ones could leak into its free text.
      const found = await extractCandidates(pageId, title, blocks, []);
      const known = [...(prev?.dismissed ?? []), ...(await listDecisions()).filter((d) => d.evidence.pageId === pageId).map((d) => d.evidence.quote)];
      candidates = found.filter((f) => !known.some((q) => sameQuote(q, f.evidence.quote)));
    }
    await saveInbox({ ...entry, pageTitle: title || entry.pageTitle, candidates });
  } catch (e) {
    console.error('Inbox scan failed', e instanceof Error ? e.name : 'unknown');
  }
}

/** Entries with candidates on pages the caller can see, newest first. Throws if access cannot be checked. */
async function visibleEntries(): Promise<InboxEntry[]> {
  const entries = (await listInbox()).filter((e) => e.candidates.length);
  if (!entries.length) return [];
  const visible = await visiblePageIds(entries.map((e) => e.pageId));
  return entries.filter((e) => visible.has(e.pageId)).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
}

/** The stored candidate on a page the caller can see. Same message for missing and hidden, so nothing is revealed. */
async function storedCandidate(pageId: unknown, quote: unknown): Promise<{ entry: InboxEntry; candidate: Candidate }> {
  const id = String(pageId ?? '');
  const entry = /^\d+$/.test(id) ? await getInbox(id) : undefined;
  const candidate = entry?.candidates.find((c) => c.evidence.quote === quote);
  if (!entry || !candidate || !(await visiblePageIds([id])).has(id)) throw new Error('This suggestion is no longer in the inbox');
  return { entry, candidate };
}

async function removeCandidate(pageId: string, quote: string, dismissed = false) {
  // Re-read: a rescan may have replaced the entry while the decision was being saved.
  const fresh = (await getInbox(pageId)) as InboxEntry | undefined;
  // The emptied entry stays so its page version is still remembered.
  if (!fresh) return;
  const next: InboxEntry = { ...fresh, candidates: fresh.candidates.filter((c) => c.evidence.quote !== quote) };
  if (dismissed) next.dismissed = [...(fresh.dismissed ?? []).filter((q) => q !== normalise(quote)), normalise(quote)].slice(-MAX_DISMISSED);
  await saveInbox(next);
}

const EDITABLE = ['title', 'statement', 'rationale', 'alternatives', 'topics', 'decidedBy', 'decidedOn'] as const;

interface AcceptPayload {
  pageId: string;
  quote: string;
  candidate?: Partial<Candidate>;
  status: 'Accepted' | 'Proposed';
  supersedes?: string;
}

export async function accept(req: Request<AcceptPayload>): Promise<Decision> {
  const { pageId, quote, candidate: edit = {}, status, supersedes } = req.payload ?? ({} as AcceptPayload);
  const { entry, candidate } = await storedCandidate(pageId, quote);
  const merged: Record<string, unknown> = { ...candidate };
  for (const k of EDITABLE) if (edit[k] !== undefined) merged[k] = edit[k];
  merged.evidence = candidate.evidence;
  const decision = await saveConfirmed(
    entry.pageId,
    merged as unknown as Candidate,
    status,
    typeof supersedes === 'string' && supersedes ? supersedes : undefined,
    req.context.accountId,
  );
  await removeCandidate(entry.pageId, candidate.evidence.quote);
  return decision;
}

export async function dismiss(req: Request<{ pageId: string; quote: string }>) {
  const { entry, candidate } = await storedCandidate(req.payload?.pageId, req.payload?.quote);
  // A dismissed quote is never suggested again, so only page editors may drop it for everyone.
  await requireEditable([entry.pageId]);
  await removeCandidate(entry.pageId, candidate.evidence.quote, true);
  return { ok: true };
}

export function defineInbox(resolver: Resolver) {
  resolver.define('inbox.list', () => visibleEntries());
  resolver.define('inbox.count', async () => (await visibleEntries()).reduce((n, e) => n + e.candidates.length, 0));
  resolver.define('inbox.accept', accept);
  resolver.define('inbox.dismiss', dismiss);
}

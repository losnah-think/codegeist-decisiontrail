// Atlassian personal data reporting: the register stores account ids (who confirmed, changed or answered a decision).
import { privacy } from '@forge/api';
import { getDecision, getLastPrivacyReport, listDecisions, saveDecision, saveLastPrivacyReport } from '../shared/store';
import type { Decision } from '../shared/types';

/** Stored in place of an account id when none was available, and after Atlassian reports the account closed. Never reported. */
const NO_ACCOUNT = 'unknown';
/** Accounts per request, the reporting API's limit. */
const BATCH = 90;
/** A run sooner than this after the last report is skipped: a deploy restarts the weekly schedule, and Forge can run a trigger twice. */
const MIN_GAP_MS = 6 * 24 * 60 * 60 * 1000;
/** Longest wait honoured from a Retry-After header, so one rate limit cannot use up the function's 900 seconds. */
const MAX_RETRY_WAIT_S = 120;

type Update = Awaited<ReturnType<typeof privacy.reportPersonalData>>[number];
type Rejection = { status?: unknown; headers?: { get?: (name: string) => string | null } };

/** Every account id the register stores, with the oldest time it was stored (the time the report asks for). */
export function storedAccounts(decisions: Decision[]): Map<string, string> {
  const oldest = new Map<string, string>();
  const add = (id: string | undefined, at: string) => {
    if (!id || id === NO_ACCOUNT) return;
    const seen = oldest.get(id);
    if (!seen || at < seen) oldest.set(id, at);
  };
  for (const d of decisions) {
    add(d.confirmedBy, d.createdAt);
    for (const e of [...d.history, ...d.links]) add(e.by, e.at);
  }
  return oldest;
}

/**
 * Removes a closed account from a decision: its id, and the notes the person typed (status changes, Jira answers).
 * Notes the app wrote, such as "Replaced by DT-006", stay so the trail stays readable. Returns whether anything changed.
 */
export function eraseAccount(d: Decision, accountId: string): boolean {
  let changed = false;
  if (d.confirmedBy === accountId) {
    d.confirmedBy = NO_ACCOUNT;
    changed = true;
  }
  for (const e of [...d.history, ...d.links]) {
    if (e.by !== accountId) continue;
    e.by = NO_ACCOUNT;
    if (!('action' in e) || e.action === 'status') delete e.note;
    changed = true;
  }
  return changed;
}

/** Reports one batch; on a rate limit waits as told by Retry-After and tries once more. */
async function reportBatch(batch: { accountId: string; updatedAt: string }[]): Promise<Update[]> {
  try {
    return await privacy.reportPersonalData(batch);
  } catch (err) {
    const { status, headers } = (err ?? {}) as Rejection;
    if (status !== 429) throw err;
    const told = Number(headers?.get?.('Retry-After'));
    const wait = Number.isFinite(told) && told >= 0 ? Math.min(told, MAX_RETRY_WAIT_S) : 30;
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    return privacy.reportPersonalData(batch);
  }
}

/**
 * Weekly scheduled trigger: reports stored account ids one batch at a time, then erases the accounts Atlassian reports closed.
 * A failed batch does not stop the others or the erasure; the run then throws so the failure shows in the logs.
 */
export async function reportPersonalData(): Promise<void> {
  const last = await getLastPrivacyReport();
  if (last && Date.now() - Date.parse(last) < MIN_GAP_MS) return;

  const decisions = await listDecisions();
  const accounts = [...storedAccounts(decisions)].map(([accountId, updatedAt]) => ({ accountId, updatedAt }));
  const closed: string[] = [];
  let failure: unknown;
  for (let i = 0; i < accounts.length; i += BATCH) {
    try {
      // 'updated' needs nothing: the register keeps account ids only, never names or emails.
      closed.push(...(await reportBatch(accounts.slice(i, i + BATCH))).filter((u) => u.status === 'closed').map((u) => u.accountId));
    } catch (err) {
      failure ??= err;
    }
  }

  for (const { id } of decisions.filter((d) => closed.some((a) => storedAccounts([d]).has(a)))) {
    // shortcut: re-read then write, so an edit landing between the two is lost, and a save that started before the erase can bring the id back until next week; fine for a weekly job, move to a conditional write if edits get frequent
    const fresh = await getDecision(id);
    if (fresh && closed.reduce((changed, a) => eraseAccount(fresh, a) || changed, false)) await saveDecision(fresh);
  }

  if (failure !== undefined) {
    // Log the HTTP status only: the rejected response can echo account ids.
    console.error('personal data report failed', (failure as Rejection)?.status ?? 'no status');
    throw new Error('personal data report failed');
  }
  await saveLastPrivacyReport(new Date().toISOString());
}

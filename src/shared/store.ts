import { kvs, WhereConditions } from '@forge/kvs';
import type { ConflictReport, Decision } from './types';

const DECISION = 'decision:';
const CONFLICT = 'conflict:';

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

export async function listDecisions(): Promise<Decision[]> {
  const out: Decision[] = [];
  let cursor: string | undefined;
  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith(DECISION)).limit(100);
    if (cursor) query = query.cursor(cursor);
    const page = await query.getMany<Decision>();
    out.push(...page.results.map((r) => r.value));
    cursor = page.nextCursor;
  } while (cursor);
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export const getConflictReport = (issueId: string) => kvs.get<ConflictReport>(CONFLICT + issueId);
export const saveConflictReport = (r: ConflictReport) => kvs.set(CONFLICT + r.issueId, r);

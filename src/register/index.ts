import type Resolver from '@forge/resolver';
import { onlyVisible } from '../shared/access';
import { getDecision, listDecisions, saveDecision } from '../shared/store';
import type { Decision, DecisionStatus } from '../shared/types';

const MOVES: Partial<Record<DecisionStatus, DecisionStatus[]>> = {
  Proposed: ['Accepted', 'Rejected'],
  Accepted: ['Rejected'],
  Rejected: ['Proposed'],
};

type Req<T> = { payload: T; context: { accountId?: string } };

const HISTORY_LIMIT = 100;

async function visibleDecision(id: unknown): Promise<Decision> {
  const d = typeof id === 'string' && id ? await getDecision(id) : undefined;
  // A failed access check answers like a missing id, so errors never confirm that a hidden decision exists.
  const visible = d ? await onlyVisible([d]).catch(() => []) : [];
  if (!d || !visible.length) throw new Error('Decision not found');
  return d;
}

/** Appends to history, keeping the newest entries so a record cannot outgrow the storage value limit. */
function record(d: Decision, entry: Decision['history'][number]) {
  d.history = [...d.history, entry].slice(-HISTORY_LIMIT);
}

export function defineRegister(resolver: Resolver) {
  resolver.define('register.list', async () => onlyVisible(await listDecisions()));

  resolver.define('register.get', async ({ payload }: Req<{ id: string }>) => visibleDecision(payload.id));

  resolver.define('register.setStatus', async ({ payload, context }: Req<{ id: string; status: DecisionStatus; note?: string }>) => {
    const d = await visibleDecision(payload.id);
    if (!MOVES[d.status]?.includes(payload.status)) throw new Error(`Cannot move a ${d.status} decision to ${payload.status}`);
    const at = new Date().toISOString();
    const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 1000) : '';
    record(d, { at, by: context.accountId ?? 'unknown', action: 'status', from: d.status, to: payload.status, ...(note && { note }) });
    d.status = payload.status;
    d.updatedAt = at;
    await saveDecision(d);
    return d;
  });

  resolver.define('register.supersede', async ({ payload, context }: Req<{ id: string; byId: string }>) => {
    if (payload.id === payload.byId) throw new Error('A decision cannot replace itself');
    const [old, next] = [await visibleDecision(payload.id), await visibleDecision(payload.byId)];
    if (old.status !== 'Accepted' || next.status !== 'Accepted') throw new Error('Only Accepted decisions can be superseded');
    const at = new Date().toISOString();
    const by = context.accountId ?? 'unknown';
    record(old, { at, by, action: 'superseded', from: 'Accepted', to: 'Superseded', note: `Replaced by ${next.id}` });
    old.status = 'Superseded';
    old.supersededBy = next.id;
    old.updatedAt = at;
    record(next, { at, by, action: 'superseded', note: `Replaces ${old.id}` });
    next.supersedes = old.id;
    next.updatedAt = at;
    await saveDecision(old);
    await saveDecision(next);
    return { old, next };
  });
}

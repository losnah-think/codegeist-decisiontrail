import type Resolver from '@forge/resolver';
import { onlyVisible, requireEditable } from '../shared/access';
import { applyEdit, EDITABLE_STATUSES, parseEdit } from './edit';
import { getDecision, listDecisions, saveDecision } from '../shared/store';
import type { Decision, DecisionStatus } from '../shared/types';

// history shows the labels people see in the edit form, not field names
const FIELD_LABEL: Record<string, string> = { rationale: 'why', alternatives: 'set-aside options', decidedBy: 'decided by', decidedOn: 'decided on' };

const MOVES: Partial<Record<DecisionStatus, DecisionStatus[]>> = {
  Proposed: ['Accepted', 'Rejected'],
  Accepted: ['Rejected'],
  Rejected: ['Proposed'],
};

type Req<T> = { payload: T; context: { accountId?: string } };

const HISTORY_LIMIT = 100;
const ID = /^DT-\d{3,}$/;

async function visibleDecision(id: unknown): Promise<Decision> {
  const d = typeof id === 'string' && ID.test(id) ? await getDecision(id) : undefined;
  // A failed access check answers like a missing id, so errors never confirm that a hidden decision exists.
  const visible = d ? await onlyVisible([d]).catch(() => []) : [];
  if (!d || !visible.length) throw new Error('Decision not found');
  return d;
}

/** A decision the caller can see and may change: viewing the source page is not enough. */
async function editableDecision(id: unknown): Promise<Decision> {
  const d = await visibleDecision(id);
  await requireEditable([d.evidence.pageId]);
  return d;
}

/** Jira notes stay out of register replies: the reader may not be allowed to see the work item they were written on. */
const withoutNotes = (d: Decision): Decision => ({ ...d, links: d.links.map(({ note: _note, ...l }) => l) });

/** Appends to history, keeping the newest entries so a record cannot outgrow the storage value limit. */
function record(d: Decision, entry: Decision['history'][number]) {
  d.history = [...d.history, entry].slice(-HISTORY_LIMIT);
}

export function defineRegister(resolver: Resolver) {
  resolver.define('register.list', async () => (await onlyVisible(await listDecisions())).map(withoutNotes));

  resolver.define('register.get', async ({ payload }: Req<{ id: string }>) => withoutNotes(await visibleDecision(payload.id)));

  resolver.define('register.setStatus', async ({ payload, context }: Req<{ id: string; status: DecisionStatus; note?: string }>) => {
    const d = await editableDecision(payload.id);
    if (!MOVES[d.status]?.includes(payload.status)) throw new Error(`Cannot move a ${d.status} decision to ${payload.status}`);
    const at = new Date().toISOString();
    const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 1000) : '';
    record(d, { at, by: context.accountId ?? 'unknown', action: 'status', from: d.status, to: payload.status, ...(note && { note }) });
    d.status = payload.status;
    d.updatedAt = at;
    await saveDecision(d);
    return withoutNotes(d);
  });

  resolver.define('register.update', async ({ payload, context }: Req<{ id: string; fields: unknown }>) => {
    const d = await editableDecision(payload.id);
    if (!EDITABLE_STATUSES.includes(d.status)) throw new Error(`A ${d.status} decision cannot be edited`);
    const changed = applyEdit(d, parseEdit(payload.fields));
    if (!changed.length) return withoutNotes(d);
    const at = new Date().toISOString();
    record(d, { at, by: context.accountId ?? 'unknown', action: 'edited', note: changed.map((f) => FIELD_LABEL[f] ?? f).join(', ') });
    d.updatedAt = at;
    await saveDecision(d);
    return withoutNotes(d);
  });

  resolver.define('register.supersede', async ({ payload, context }: Req<{ id: string; byId: string }>) => {
    if (payload.id === payload.byId) throw new Error('A decision cannot replace itself');
    const [old, next] = [await visibleDecision(payload.id), await visibleDecision(payload.byId)];
    if (old.status !== 'Accepted' || next.status !== 'Accepted') throw new Error('Only Accepted decisions can be superseded');
    await requireEditable([old.evidence.pageId, next.evidence.pageId]);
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
    return { old: withoutNotes(old), next: withoutNotes(next) };
  });
}

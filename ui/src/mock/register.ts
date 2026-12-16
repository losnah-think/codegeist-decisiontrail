import { applyEdit, EDITABLE_STATUSES, parseEdit } from '../../../src/register/edit';
import type { Decision, DecisionStatus } from '../types';
import { fixtureDecisions } from './fixtures';
import type { MockHandler } from './index';

const decisions: Decision[] = structuredClone(fixtureDecisions);
const MOVES: Partial<Record<DecisionStatus, DecisionStatus[]>> = { Proposed: ['Accepted', 'Rejected'], Accepted: ['Rejected'], Rejected: ['Proposed'] };

const find = (id: string) => {
  const d = decisions.find((x) => x.id === id);
  if (!d) throw new Error('Decision not found');
  return d;
};

export const registerMocks: Record<string, MockHandler> = {
  'register.list': () => structuredClone(decisions),
  'register.get': ({ id }) => structuredClone(find(id)),
  'register.setStatus': ({ id, status, note }) => {
    const d = find(id);
    if (!MOVES[d.status]?.includes(status)) throw new Error(`Cannot move a ${d.status} decision to ${status}`);
    const at = new Date().toISOString();
    d.history.push({ at, by: 'demo-user', action: 'status', from: d.status, to: status, note });
    d.status = status;
    d.updatedAt = at;
    return structuredClone(d);
  },
  'register.update': ({ id, fields }) => {
    const d = find(id);
    if (!EDITABLE_STATUSES.includes(d.status)) throw new Error(`A ${d.status} decision cannot be edited`);
    const changed = applyEdit(d, parseEdit(fields));
    if (changed.length) {
      const at = new Date().toISOString();
      d.history.push({ at, by: 'demo-user', action: 'edited', note: changed.join(', ') });
      d.updatedAt = at;
    }
    return structuredClone(d);
  },
  'register.supersede': ({ id, byId }) => {
    if (id === byId) throw new Error('A decision cannot replace itself');
    const [old, next] = [find(id), find(byId)];
    if (old.status !== 'Accepted' || next.status !== 'Accepted') throw new Error('Only Accepted decisions can be superseded');
    const at = new Date().toISOString();
    old.history.push({ at, by: 'demo-user', action: 'superseded', from: 'Accepted', to: 'Superseded', note: `Replaced by ${next.id}` });
    old.status = 'Superseded';
    old.supersededBy = next.id;
    old.updatedAt = at;
    next.history.push({ at, by: 'demo-user', action: 'superseded', note: `Replaces ${old.id}` });
    next.supersedes = old.id;
    next.updatedAt = at;
    return { old: structuredClone(old), next: structuredClone(next) };
  },
};

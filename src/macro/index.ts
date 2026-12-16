import type Resolver from '@forge/resolver';
import { onlyVisible } from '../shared/access';
import { getDecision, listDecisions } from '../shared/store';
import type { Decision, DecisionStatus } from '../shared/types';

type Req<T> = { payload: T };

const SEARCH_LIMIT = 20;
const ID = /^DT-\d{3,}$/;

/** What a page reader gets: no Jira links or history, which they may not be allowed to see. */
export type MacroDecision = Omit<Decision, 'links' | 'history'> & { replacedBy?: { id: string; title: string; status: DecisionStatus } };

const strip = ({ links: _links, history: _history, ...rest }: Decision) => rest;

// An access-check failure answers like a missing id, so errors never confirm that a hidden decision exists.
const visible = (d: Decision | undefined) => (d ? onlyVisible([d]).then((v) => v[0], () => undefined) : Promise.resolve(undefined));

export function defineMacro(resolver: Resolver) {
  resolver.define('macro.get', async ({ payload }: Req<{ decisionId: string }>): Promise<MacroDecision> => {
    const id = payload?.decisionId;
    const d = typeof id === 'string' && ID.test(id) ? await visible(await getDecision(id)) : undefined;
    if (!d) throw new Error('Decision not found');
    const out: MacroDecision = strip(d);
    if (d.status === 'Superseded' && d.supersededBy) {
      const r = await visible(await getDecision(d.supersededBy));
      if (r) out.replacedBy = { id: r.id, title: r.title, status: r.status };
    }
    return out;
  });

  resolver.define('macro.search', async ({ payload }: Req<{ query?: string }>) => {
    const q = (typeof payload?.query === 'string' ? payload.query : '').trim().toLowerCase();
    const hits = (await listDecisions())
      .filter((d) => d.status === 'Accepted' || d.status === 'Proposed')
      .filter((d) => !q || [d.id, d.title, d.statement, ...d.topics].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return (await onlyVisible(hits)).slice(0, SEARCH_LIMIT).map(({ id, title, status, statement }) => ({ id, title, status, statement }));
  });
}

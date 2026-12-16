import type { MockHandler } from './index';
import { fixtureDecisions } from './fixtures';

export const macroMocks: Record<string, MockHandler> = {
  'macro.get': ({ decisionId }) => {
    const d = fixtureDecisions.find((x) => x.id === decisionId);
    if (!d) throw new Error('Decision not found');
    const { links: _links, history: _history, ...card } = d;
    const r = d.status === 'Superseded' ? fixtureDecisions.find((x) => x.id === d.supersededBy) : undefined;
    return r ? { ...card, replacedBy: { id: r.id, title: r.title, status: r.status } } : card;
  },
  'macro.search': ({ query = '' }) => {
    const q = String(query).trim().toLowerCase();
    return fixtureDecisions
      .filter((d) => d.status === 'Accepted' || d.status === 'Proposed')
      .filter((d) => !q || [d.id, d.title, d.statement, ...d.topics].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, 20)
      .map(({ id, title, status, statement }) => ({ id, title, status, statement }));
  },
};

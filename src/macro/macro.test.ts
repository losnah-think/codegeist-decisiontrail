import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const requestConfluence = vi.fn();
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestConfluence }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), ''),
}));

const { defineMacro } = await import('./index');
const store = await import('../shared/store');

const decision = (id: string, status: Decision['status'], pageId: string, over: Partial<Decision> = {}): Decision => ({
  id,
  title: `Title ${id}`,
  statement: 'Orders live in PostgreSQL.',
  rationale: 'Transactions.',
  alternatives: [],
  topics: ['orders'],
  status,
  evidence: { pageId, pageTitle: 'Review', blockIndex: 0, quote: 'q' },
  confirmedBy: 'u',
  createdAt: `2026-01-${id.slice(-2)}T00:00:00.000Z`,
  updatedAt: '2026-01-01T00:00:00.000Z',
  history: [{ at: 'x', by: 'u', action: 'created' }],
  links: [{ issueKey: 'ORB-1', outcome: 'Acknowledged', by: 'u', at: 'x' }],
  ...over,
});

const defs: Record<string, (req: unknown) => Promise<any>> = {};
defineMacro({ define: (n: string, fn: (req: unknown) => Promise<any>) => (defs[n] = fn) } as never);
const get = (decisionId: unknown) => defs['macro.get']({ payload: { decisionId } });
const search = (query?: string) => defs['macro.search']({ payload: { query } });

const canSee = (...ids: string[]) =>
  requestConfluence.mockImplementation(async (url: string) => {
    const asked = new URL(`http://x${url.replace('/wiki/api/v2/pages', '/p')}`).searchParams.get('id')!.split(',');
    return { ok: true, json: async () => ({ results: asked.filter((i) => ids.includes(i)).map((id) => ({ id })) }) };
  });

beforeEach(async () => {
  requestConfluence.mockReset();
  const data = ((await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> }).__data;
  data.clear();
  await store.saveDecision(decision('DT-001', 'Accepted', '1'));
  await store.saveDecision(decision('DT-002', 'Superseded', '2', { supersededBy: 'DT-004' }));
  await store.saveDecision(decision('DT-003', 'Rejected', '1'));
  await store.saveDecision(decision('DT-004', 'Accepted', '4', { supersedes: 'DT-002', title: 'Webhooks for partners', topics: ['api'] }));
});

describe('macro.get', () => {
  it('returns the decision without links or history', async () => {
    canSee('1');
    const d = await get('DT-001');
    expect(d.id).toBe('DT-001');
    expect(d).not.toHaveProperty('links');
    expect(d).not.toHaveProperty('history');
    expect(d).not.toHaveProperty('replacedBy');
  });

  it('adds the replacement only when it is visible too', async () => {
    canSee('2', '4');
    expect((await get('DT-002')).replacedBy).toEqual({ id: 'DT-004', title: 'Webhooks for partners', status: 'Accepted' });
    canSee('2');
    expect(await get('DT-002')).not.toHaveProperty('replacedBy');
  });

  it('answers hidden, missing, malformed and unverifiable ids the same way', async () => {
    canSee('1');
    for (const id of ['DT-002', 'DT-099', 'dt-001', 'DT-1', '', 7, undefined]) await expect(get(id)).rejects.toThrow('Decision not found');
    requestConfluence.mockResolvedValue({ ok: false, status: 500 });
    await expect(get('DT-001')).rejects.toThrow('Decision not found');
  });
});

describe('macro.search', () => {
  it('lists visible accepted and proposed decisions, newest first, in compact form', async () => {
    canSee('1', '2', '4');
    const hits = await search('');
    expect(hits.map((h: { id: string }) => h.id)).toEqual(['DT-004', 'DT-001']);
    expect(Object.keys(hits[0]).sort()).toEqual(['id', 'statement', 'status', 'title']);
  });

  it('matches id, title, statement and topics case-insensitively and hides invisible pages', async () => {
    canSee('1');
    expect((await search('dt-001')).length).toBe(1);
    expect((await search('POSTGRES')).length).toBe(1);
    expect((await search('ORDERS')).length).toBe(1);
    expect(await search('webhooks')).toEqual([]);
    canSee('1', '4');
    expect((await search('webhooks')).map((h: { id: string }) => h.id)).toEqual(['DT-004']);
  });

  it('returns at most 20', async () => {
    for (let i = 10; i < 40; i++) await store.saveDecision(decision(`DT-0${i}`, 'Proposed', '1', { createdAt: `2026-02-${i}T00:00:00.000Z` }));
    canSee('1');
    const hits = await search();
    expect(hits.length).toBe(20);
    expect(hits[0].id).toBe('DT-039');
  });
});

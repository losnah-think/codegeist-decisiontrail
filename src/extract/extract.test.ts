import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
vi.mock('@forge/llm', () => ({ chat: vi.fn() }));
const requestConfluence = vi.fn();
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestConfluence }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
}));

const { chat } = await import('@forge/llm');
const kvs = (await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> };
const store = await import('../shared/store');
const { findCandidates, confirm } = await import('./index');

const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const page = (...texts: string[]) => ({
  ok: true,
  status: 200,
  json: async () => ({ id: '1006', title: 'Checkout sync, 15 Dec', body: { atlas_doc_format: { value: JSON.stringify({ type: 'doc', content: texts.map(para) }) } } }),
});
// Page reads return `res`; access checks (/pages?id=...) see only the `visible` page ids; edit checks fail for `readOnly` pages.
const readOnly = new Set<string>();
const serve = (res: unknown, visible = ['1001']) =>
  requestConfluence.mockImplementation(async (path: string) => {
    if (path.startsWith('/wiki/api/v2/pages?id=')) return { ok: true, status: 200, json: async () => ({ results: visible.map((id) => ({ id })) }) };
    const edit = /^\/wiki\/api\/v2\/pages\/(\d+)\/operations$/.exec(path);
    if (edit) return { ok: true, status: 200, json: async () => ({ operations: [{ operation: 'read', targetType: 'page' }, ...(readOnly.has(edit[1]) ? [] : [{ operation: 'update', targetType: 'page' }])] }) };
    return res;
  });
const modelSays = (candidates: unknown[]) =>
  vi.mocked(chat).mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify({ candidates }) } }] } as never);
const req = (payload: unknown = {}) => ({ payload, context: { accountId: 'acc-1', extension: { content: { id: '1006' } } } }) as never;

const accepted = (id: string, status: Decision['status'] = 'Accepted') =>
  ({ id, title: 'Old', statement: 'Old rule', status, history: [], links: [], evidence: { pageId: '1001', pageTitle: 'p', blockIndex: 0, quote: 'q' } }) as unknown as Decision;

const base = { title: 'Webhooks for partners', statement: 'Order status is pushed by webhook.', rationale: 'Polling load', alternatives: [], topics: ['API', 'api'] };

beforeEach(() => {
  kvs.__data.clear();
  vi.mocked(chat).mockReset();
  requestConfluence.mockReset();
  readOnly.clear();
});

describe('extract.findCandidates', () => {
  it('drops candidates whose quote is not in the page and corrects a wrong blockIndex', async () => {
    serve(page('Agenda for the sync', 'We decided to push order status by webhook.'));
    modelSays([
      { ...base, quote: 'push order status by webhook', blockIndex: 0 },
      { ...base, title: 'Invented', quote: 'We will move to GraphQL', blockIndex: 1 },
      { ...base, title: '', quote: 'push order status by webhook', blockIndex: 1 },
    ]);
    const out = await findCandidates(req());
    expect(requestConfluence).toHaveBeenCalledWith('/wiki/api/v2/pages/1006?body-format=atlas_doc_format');
    expect(out).toMatchObject({ pageId: '1006', pageTitle: 'Checkout sync, 15 Dec', blockCount: 2 });
    expect(out.candidates).toHaveLength(1);
    expect(out.candidates[0].evidence).toEqual({ pageId: '1006', pageTitle: 'Checkout sync, 15 Dec', blockIndex: 1, quote: 'push order status by webhook' });
    expect(out.candidates[0].topics).toEqual(['api']);
  });

  it('keeps possibleSupersedes only for an existing Accepted decision', async () => {
    await store.saveDecision(accepted('DT-001'));
    await store.saveDecision(accepted('DT-002', 'Superseded'));
    serve(page('We decided to push order status by webhook.'));
    const quote = 'push order status by webhook';
    modelSays([
      { ...base, quote, possibleSupersedes: { id: 'DT-001', reason: 'Replaces polling' } },
      { ...base, quote, possibleSupersedes: { id: 'DT-002', reason: 'x' } },
      { ...base, quote, possibleSupersedes: { id: 'DT-404', reason: 'x' } },
    ]);
    const { candidates } = await findCandidates(req());
    expect(candidates.map((c) => c.possibleSupersedes?.id)).toEqual(['DT-001', undefined, undefined]);
  });

  it('drops a decision date whose year the page never writes', async () => {
    serve(page('Sync on 1 Dec.', 'We decided to push order status by webhook.', 'Signed off on 2026-12-01.'));
    const quote = 'push order status by webhook';
    modelSays([
      { ...base, quote, decidedOn: '2024-12-01' },
      { ...base, quote, decidedOn: '2026-12-01' },
    ]);
    const { candidates } = await findCandidates(req());
    expect(candidates.map((c) => c.decidedOn)).toEqual([undefined, '2026-12-01']);
  });
});

describe('extract.confirm', () => {
  const candidate = { ...base, evidence: { pageId: '1006', pageTitle: 'Checkout sync, 15 Dec', blockIndex: 0, quote: 'push order status by webhook' } };

  it('rejects a quote missing from the re-fetched page', async () => {
    serve(page('The webhook idea was dropped.'));
    await expect(confirm(req({ candidate, status: 'Accepted' }))).rejects.toThrow(/no longer on this page/);
    expect(kvs.__data.size).toBe(0);
  });

  it('rejects an unknown status', async () => {
    await expect(confirm(req({ candidate, status: 'Superseded' }))).rejects.toThrow(/Accepted or Proposed/);
  });

  it('saves a decision and marks the replaced one Superseded with links both ways', async () => {
    await store.saveDecision(accepted('DT-001'));
    serve(page('We decided to push order status by webhook.'));
    // The counter is still 0, so this also proves an id already in storage is skipped, not overwritten.
    const saved = await confirm(req({ candidate, status: 'Accepted', supersedes: 'DT-001' }));
    expect(saved).toMatchObject({ id: 'DT-002', status: 'Accepted', supersedes: 'DT-001', confirmedBy: 'acc-1', links: [] });
    expect(saved.history[0]).toMatchObject({ action: 'created', to: 'Accepted', by: 'acc-1' });
    const old = await store.getDecision('DT-001');
    expect(old).toMatchObject({ status: 'Superseded', supersededBy: 'DT-002' });
    expect(old!.history.at(-1)).toMatchObject({ action: 'superseded', from: 'Accepted', to: 'Superseded' });
    expect(await store.getDecision('DT-002')).toEqual(saved);
  });

  it('refuses to supersede with a proposed decision or a non-accepted one', async () => {
    await store.saveDecision(accepted('DT-001'));
    await store.saveDecision(accepted('DT-002', 'Superseded'));
    serve(page('We decided to push order status by webhook.'));
    await expect(confirm(req({ candidate, status: 'Proposed', supersedes: 'DT-001' }))).rejects.toThrow(/Only an accepted/);
    await expect(confirm(req({ candidate, status: 'Accepted', supersedes: 'DT-002' }))).rejects.toThrow(/not an accepted/);
    expect((await store.getDecision('DT-001'))!.status).toBe('Accepted');
  });

  it('never sends decisions from hidden pages to the model (H2)', async () => {
    await store.saveDecision(accepted('DT-001'));
    await store.saveDecision({ ...accepted('DT-009'), statement: 'Secret rule', evidence: { pageId: '2002', pageTitle: 'Hidden', blockIndex: 0, quote: 'q' } } as Decision);
    serve(page('We decided to push order status by webhook.'), ['1001']);
    modelSays([{ ...base, quote: 'push order status by webhook', blockIndex: 0, possibleSupersedes: { id: 'DT-009', reason: 'r' } }]);
    const out = await findCandidates(req());
    const prompt = JSON.stringify(vi.mocked(chat).mock.calls[0][0]);
    expect(prompt).toContain('DT-001');
    expect(prompt).not.toContain('Secret rule');
    expect(out.candidates[0].possibleSupersedes).toBeUndefined();
  });

  it('refuses to supersede a decision whose page the user cannot see, with the same message (H1)', async () => {
    await store.saveDecision({ ...accepted('DT-009'), evidence: { pageId: '2002', pageTitle: 'Hidden', blockIndex: 0, quote: 'q' } } as Decision);
    serve(page('We decided to push order status by webhook.'), ['1006']);
    const candidate = { ...base, evidence: { pageId: '1006', pageTitle: 'x', blockIndex: 0, quote: 'push order status by webhook' } };
    await expect(confirm(req({ candidate, status: 'Accepted', supersedes: 'DT-009' }))).rejects.toThrow('DT-009 is not an accepted decision');
    expect((await store.getDecision('DT-009'))?.status).toBe('Accepted');
  });

  it('refuses to save from a page the user can only view, and to supersede a decision on such a page (V9)', async () => {
    const candidate = { ...base, evidence: { pageId: '1006', pageTitle: 'x', blockIndex: 0, quote: 'push order status by webhook' } };
    serve(page('We decided to push order status by webhook.'), ['1001', '1006']);
    readOnly.add('1006');
    await expect(confirm(req({ candidate, status: 'Accepted' }))).rejects.toThrow('can edit the source page');
    readOnly.clear();
    await store.saveDecision(accepted('DT-001'));
    readOnly.add('1001');
    await expect(confirm(req({ candidate, status: 'Accepted', supersedes: 'DT-001' }))).rejects.toThrow('can edit the source page');
    expect((await store.getDecision('DT-001'))!.status).toBe('Accepted');
    expect((await store.listDecisions()).map((d) => d.id)).toEqual(['DT-001']);
  });

  it('fails closed when the edit check cannot be answered (V9)', async () => {
    const candidate = { ...base, evidence: { pageId: '1006', pageTitle: 'x', blockIndex: 0, quote: 'push order status by webhook' } };
    const pageOk = page('We decided to push order status by webhook.');
    requestConfluence.mockImplementation(async (path: string) => (path.endsWith('/operations') ? { ok: false, status: 503, json: async () => ({}) } : pageOk));
    await expect(confirm(req({ candidate, status: 'Accepted' }))).rejects.toThrow('can edit the source page');
    expect(await store.listDecisions()).toEqual([]);
  });
});

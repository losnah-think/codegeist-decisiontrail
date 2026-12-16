import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Candidate, Decision, InboxEntry } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
vi.mock('@forge/llm', () => ({ chat: vi.fn() }));
// Calls are recorded as (who, path) so tests can tell app reads from user reads.
const requestConfluence = vi.fn();
vi.mock('@forge/api', () => ({
  default: {
    asUser: () => ({ requestConfluence: (p: string) => requestConfluence('user', p) }),
    asApp: () => ({ requestConfluence: (p: string) => requestConfluence('app', p) }),
  },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
}));

const { chat } = await import('@forge/llm');
const kvs = (await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> };
const store = await import('../shared/store');
const { onPageEvent, accept, dismiss, defineInbox } = await import('./index');

const handlers: Record<string, (req: unknown) => Promise<unknown>> = {};
defineInbox({ define: (name: string, fn: (req: unknown) => Promise<unknown>) => (handlers[name] = fn) } as never);

const QUOTE = 'Send order status webhooks from a retrying queue.';
const TEXTS = ['Agenda for the checkout sync', 'Open question: who owns the queue?', QUOTE, 'Action: Mina drafts the runbook.'];
const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const pageRes = (texts: string[]) => ({
  ok: true,
  status: 200,
  json: async () => ({ id: '1006', title: 'Checkout sync, 15 Dec', body: { atlas_doc_format: { value: JSON.stringify({ type: 'doc', content: texts.map(para) }) } } }),
});
// Page reads return the page; access checks (/pages?id=...) see only `visible`; edit checks fail for `readOnly` pages.
const readOnly = new Set<string>();
const serve = (texts = TEXTS, visible = ['1006']) =>
  requestConfluence.mockImplementation(async (_who: string, path: string) => {
    if (path.startsWith('/wiki/api/v2/pages?id=')) return { ok: true, status: 200, json: async () => ({ results: visible.map((id) => ({ id })) }) };
    const edit = /^\/wiki\/api\/v2\/pages\/(\d+)\/operations$/.exec(path);
    if (edit) return { ok: true, status: 200, json: async () => ({ operations: readOnly.has(edit[1]) ? [] : [{ operation: 'update', targetType: 'page' }] }) };
    return pageRes(texts);
  });
const raw = { title: 'Queue partner webhooks', statement: 'Webhooks go through a retrying queue.', rationale: 'Partner outages blocked checkout', alternatives: [], topics: ['webhooks'] };
const modelSays = (candidates: unknown[]) => vi.mocked(chat).mockResolvedValue({ choices: [{ message: { content: JSON.stringify({ candidates }) } }] } as never);
const event = (over: Record<string, unknown> = {}, content: Record<string, unknown> = {}) => ({
  content: { id: '1006', type: 'page', status: 'current', title: 'Checkout sync, 15 Dec', space: { key: 'ORB' }, version: { number: 2 }, ...content },
  ...over,
});
const watch = (over: Record<string, unknown> = {}) => store.saveSettings({ watchedSpaceKeys: ['ORB'], jiraProjectKeys: [], conflictThreshold: 0.6, autoDetect: true, ...over });
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const candidate = (quote = QUOTE, pageId = '1006'): Candidate => ({ ...raw, evidence: { pageId, pageTitle: 'Checkout sync, 15 Dec', blockIndex: 2, quote } });
const entry = (over: Partial<InboxEntry> = {}): InboxEntry => ({
  pageId: '1006',
  pageTitle: 'Checkout sync, 15 Dec',
  spaceKey: 'ORB',
  pageVersion: 1,
  detectedAt: ago(60 * 60_000),
  candidates: [candidate()],
  ...over,
});
const req = (payload: unknown) => ({ payload, context: { accountId: 'acc-1' } }) as never;
const modelCalls = () => vi.mocked(chat).mock.calls.length;

beforeEach(() => {
  kvs.__data.clear();
  vi.mocked(chat).mockReset();
  requestConfluence.mockReset();
  readOnly.clear();
  serve();
  modelSays([{ ...raw, quote: QUOTE, blockIndex: 2 }]);
});

describe('onPageEvent', () => {
  it('scans a watched page as the app, without sending any decision to the model', async () => {
    await watch();
    await store.saveDecision({ id: 'DT-001', title: 'Secret plan', statement: 'Hidden statement', status: 'Accepted', updatedAt: 'x', evidence: { pageId: '9', quote: 'q' } } as Decision);
    await onPageEvent(event());
    expect(requestConfluence).toHaveBeenCalledWith('app', '/wiki/api/v2/pages/1006?body-format=atlas_doc_format');
    expect(requestConfluence).not.toHaveBeenCalledWith('user', expect.anything());
    const user = String((vi.mocked(chat).mock.calls[0][0] as { messages: { content: string }[] }).messages[1].content);
    expect(user).toContain('<accepted>\n(none)');
    expect(user).not.toContain('Hidden statement');
    const saved = await store.getInbox('1006');
    expect(saved).toMatchObject({ pageVersion: 2, spaceKey: 'ORB', pageTitle: 'Checkout sync, 15 Dec' });
    expect(saved?.candidates.map((c) => c.evidence.quote)).toEqual([QUOTE]);
  });

  it.each([
    ['self-generated', event({ selfGenerated: true })],
    ['not a page', event({}, { type: 'blogpost' })],
    ['a draft', event({}, { status: 'draft' })],
    ['in an unwatched space', event({}, { space: { key: 'OTHER' } })],
  ])('skips an event that is %s', async (_name, ev) => {
    await watch();
    await onPageEvent(ev);
    expect(modelCalls()).toBe(0);
    expect(await store.getInbox('1006')).toBeUndefined();
  });

  it('scans nothing when auto-detect is off or no space is watched', async () => {
    await watch({ autoDetect: false });
    await onPageEvent(event());
    await watch({ watchedSpaceKeys: [] });
    await onPageEvent(event());
    expect(modelCalls()).toBe(0);
  });

  it('scans each page version once', async () => {
    await watch();
    await store.saveInbox(entry({ pageVersion: 2 }));
    await onPageEvent(event());
    expect(modelCalls()).toBe(0);
  });

  it('waits out the cool-down after a scan', async () => {
    await watch();
    await store.saveInbox(entry({ pageVersion: 1, detectedAt: ago(5 * 60_000) }));
    await onPageEvent(event());
    expect(modelCalls()).toBe(0);
    await store.saveInbox(entry({ pageVersion: 1, detectedAt: ago(11 * 60_000) }));
    await onPageEvent(event());
    expect(modelCalls()).toBe(1);
  });

  it('remembers short pages without calling the model', async () => {
    await watch();
    serve(['Only one line', QUOTE]);
    await onPageEvent(event());
    expect(modelCalls()).toBe(0);
    expect(await store.getInbox('1006')).toMatchObject({ pageVersion: 2, candidates: [] });
  });

  it('drops candidates already saved as decisions from the same page', async () => {
    await watch();
    await store.saveDecision({ id: 'DT-001', status: 'Accepted', evidence: { pageId: '1006', quote: '  send ORDER status webhooks from a retrying   queue. ' } } as Decision);
    await onPageEvent(event());
    expect(await store.getInbox('1006')).toMatchObject({ pageVersion: 2, candidates: [] });
  });

  it('does not suggest a dismissed quote again after a new version', async () => {
    await watch();
    serve();
    await store.saveInbox(entry({ pageVersion: 1 }));
    await dismiss(req({ pageId: '1006', quote: QUOTE }));
    await onPageEvent(event());
    expect(modelCalls()).toBe(1);
    expect(await store.getInbox('1006')).toMatchObject({ pageVersion: 2, candidates: [], dismissed: [QUOTE.toLowerCase()] });
  });

  it('logs only the error name when the scan fails', async () => {
    await watch();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(chat).mockRejectedValue(new TypeError(`model echoed ${QUOTE}`));
    await expect(onPageEvent(event())).resolves.toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain(QUOTE);
    expect(log).toHaveBeenCalledWith('Inbox scan failed', 'TypeError');
    log.mockRestore();
  });
});

describe('inbox resolvers', () => {
  beforeEach(async () => {
    await store.saveInbox(entry({ detectedAt: ago(60_000), candidates: [candidate(), candidate('Second decision quote here')] }));
    await store.saveInbox(entry({ pageId: '2001', detectedAt: ago(30_000), candidates: [candidate('Hidden page quote', '2001')] }));
    await store.saveInbox(entry({ pageId: '1005', detectedAt: ago(10_000), candidates: [] }));
  });

  it('lists and counts only entries with candidates on pages the caller can see', async () => {
    serve(TEXTS, ['1006', '1005']);
    const list = (await handlers['inbox.list']({})) as InboxEntry[];
    expect(list.map((e) => e.pageId)).toEqual(['1006']);
    expect(await handlers['inbox.count']({})).toBe(2);
  });

  it('fails closed when access cannot be checked', async () => {
    requestConfluence.mockResolvedValue({ ok: false, status: 503 });
    await expect(handlers['inbox.list']({})).rejects.toThrow(/access check failed/);
  });

  it('accepts with the stored evidence and edited text, re-verifying as the user', async () => {
    const tampered = { ...candidate(), title: 'Edited title', evidence: { pageId: '2001', pageTitle: 'x', blockIndex: 0, quote: 'Agenda for the checkout sync' } };
    const d = await accept(req({ pageId: '1006', quote: QUOTE, candidate: tampered, status: 'Accepted' }));
    expect(d).toMatchObject({ id: 'DT-001', title: 'Edited title', status: 'Accepted', confirmedBy: 'acc-1' });
    expect(d.evidence).toMatchObject({ pageId: '1006', blockIndex: 2, quote: QUOTE });
    expect(requestConfluence).toHaveBeenCalledWith('user', '/wiki/api/v2/pages/1006?body-format=atlas_doc_format');
    expect((await store.getInbox('1006'))?.candidates.map((c) => c.evidence.quote)).toEqual(['Second decision quote here']);
  });

  it('keeps the emptied entry so the version is remembered', async () => {
    await accept(req({ pageId: '1006', quote: QUOTE, status: 'Proposed' }));
    await dismiss(req({ pageId: '1006', quote: 'Second decision quote here' }));
    expect(await store.getInbox('1006')).toMatchObject({ pageVersion: 1, candidates: [] });
  });

  it('does not save when the quote is gone from the live page', async () => {
    serve(['Something else entirely now']);
    await expect(accept(req({ pageId: '1006', quote: QUOTE, status: 'Accepted' }))).rejects.toThrow(/no longer on this page/);
    expect(await store.getInbox('1006')).toMatchObject({ candidates: [expect.anything(), expect.anything()] });
  });

  it('rejects an unknown quote and a page the caller cannot see', async () => {
    await expect(accept(req({ pageId: '1006', quote: 'Not a stored quote', status: 'Accepted' }))).rejects.toThrow(/no longer in the inbox/);
    await expect(dismiss(req({ pageId: '1006', quote: 'Not a stored quote' }))).rejects.toThrow(/no longer in the inbox/);
    await expect(dismiss(req({ pageId: '2001', quote: 'Hidden page quote' }))).rejects.toThrow(/no longer in the inbox/);
    await expect(accept(req({ pageId: '2001', quote: 'Hidden page quote', status: 'Accepted' }))).rejects.toThrow(/no longer in the inbox/);
    expect((await store.getInbox('2001'))?.candidates).toHaveLength(1);
    expect(await store.listDecisions()).toEqual([]);
  });

  it('keeps at most 200 dismissed quotes, dropping the oldest', async () => {
    const old = Array.from({ length: 200 }, (_, i) => `old quote ${i}`);
    await store.saveInbox({ ...entry(), dismissed: old } as InboxEntry);
    await dismiss(req({ pageId: '1006', quote: QUOTE }));
    const { dismissed } = (await store.getInbox('1006')) as InboxEntry & { dismissed: string[] };
    expect(dismissed).toHaveLength(200);
    expect(dismissed[0]).toBe('old quote 1');
    expect(dismissed.at(-1)).toBe(QUOTE.toLowerCase());
  });

  it('dismisses a visible candidate', async () => {
    expect(await dismiss(req({ pageId: '1006', quote: QUOTE }))).toEqual({ ok: true });
    expect((await store.getInbox('1006'))?.candidates).toHaveLength(1);
  });

  it('refuses accept and dismiss from people who can only view the page (V9)', async () => {
    readOnly.add('1006');
    await expect(accept(req({ pageId: '1006', quote: QUOTE, status: 'Accepted' }))).rejects.toThrow('can edit the source page');
    await expect(dismiss(req({ pageId: '1006', quote: QUOTE }))).rejects.toThrow('can edit the source page');
    expect((await store.getInbox('1006'))?.candidates).toHaveLength(2);
    expect(await store.listDecisions()).toEqual([]);
  });
});

describe('background scan budget (V9)', () => {
  it('skips the model once the daily budget is used up and keeps earlier suggestions', async () => {
    await watch();
    await store.saveInbox(entry({ detectedAt: ago(60 * 60_000) }));
    const day = new Date().toISOString().slice(0, 10);
    kvs.__data.set('budget:background', { day, used: store.DAILY_BACKGROUND_SCANS });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await onPageEvent(event());
    warn.mockRestore();
    expect(modelCalls()).toBe(0);
    expect((await store.getInbox('1006'))?.candidates.map((c) => c.evidence.quote)).toEqual([QUOTE]);
  });
});

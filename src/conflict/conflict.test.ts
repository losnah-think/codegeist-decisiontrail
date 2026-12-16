import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const chat = vi.fn();
vi.mock('@forge/llm', () => ({ chat }));
const requestJira = vi.fn();
const requestConfluence = vi.fn();
vi.mock('@forge/api', () => ({
  default: { asApp: () => ({ requestJira }), asUser: () => ({ requestJira, requestConfluence }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), ''),
}));

const { checkText } = await import('./check');
const { defineConflict, onIssueEvent, proposes } = await import('./index');
const store = await import('../shared/store');
const kvsData = ((await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> }).__data;

const decision = (id: string, status: Decision['status'], pageId = '1001'): Decision => ({
  id,
  title: `Title ${id}`,
  statement: 'All order records live in PostgreSQL.',
  rationale: 'Transactions for refunds.',
  alternatives: [{ option: 'MongoDB', whyNot: 'No multi-document transactions.' }],
  topics: ['orders'],
  status,
  evidence: { pageId, pageTitle: 'Review', blockIndex: 1, quote: 'Keep orders in PostgreSQL.' },
  confirmedBy: 'u',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  history: [],
  links: [],
});

const reply = (findings: unknown) => chat.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(findings) } }] });
const jsonRes = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
const issueRes = (summary: string) => jsonRes({ fields: { summary, description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Details here.' }] }] } } });

const WORK = 'Move order storage to MongoDB for faster writes';

beforeEach(() => {
  kvsData.clear();
  chat.mockReset();
  requestJira.mockReset();
  requestConfluence.mockReset();
});

describe('checkText', () => {
  it('skips the model when there are no Accepted decisions', async () => {
    expect(await checkText(WORK, [decision('DT-001', 'Proposed'), decision('DT-002', 'Superseded')])).toEqual([]);
    expect(chat).not.toHaveBeenCalled();
  });

  it('keeps valid findings, clamps confidence and sorts by it', async () => {
    reply([
      { decisionId: 'DT-001', confidence: 0.7, reason: ' x'.repeat(300), workQuote: 'move order storage to MongoDB' },
      { decisionId: 'DT-003', confidence: 3, reason: 'r', workQuote: 'for faster writes' },
    ]);
    const out = await checkText(WORK, [decision('DT-001', 'Accepted'), decision('DT-003', 'Accepted')]);
    expect(out.map((f) => [f.decisionId, f.confidence])).toEqual([
      ['DT-003', 1],
      ['DT-001', 0.7],
    ]);
    expect(out[1].reason.length).toBe(400);
    expect(out[1].decisionTitle).toBe('Title DT-001');
    expect(out[1].evidence.quote).toBe('Keep orders in PostgreSQL.');
  });

  it('drops unknown ids, non-Accepted decisions and quotes not in the text', async () => {
    reply([
      { decisionId: 'DT-404', confidence: 0.9, reason: 'r', workQuote: 'move order storage to MongoDB' },
      { decisionId: 'DT-002', confidence: 0.9, reason: 'r', workQuote: 'move order storage to MongoDB' },
      { decisionId: 'DT-001', confidence: 0.9, reason: 'r', workQuote: 'rewrite billing in Rust' },
      { decisionId: 'DT-001', confidence: -2, reason: 'r', workQuote: 'order storage to MongoDB' },
    ]);
    const out = await checkText(WORK, [decision('DT-001', 'Accepted'), decision('DT-002', 'Rejected')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ decisionId: 'DT-001', confidence: 0 });
    const prompt = chat.mock.calls[0][0].messages[1].content as string;
    expect(prompt).toContain('<work>');
    expect(prompt).not.toContain('DT-002');
  });
});

describe('onIssueEvent', () => {
  beforeEach(async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
  });

  it('ignores events the app caused itself', async () => {
    await onIssueEvent({ selfGenerated: true, issue: { id: '1', key: 'ORB-1' } });
    expect(requestJira).not.toHaveBeenCalled();
  });

  it('stores a report, then skips the model while the text is unchanged', async () => {
    requestJira.mockResolvedValue(issueRes(WORK));
    reply([{ decisionId: 'DT-001', confidence: 0.86, reason: 'r', workQuote: 'move order storage to MongoDB' }]);
    await onIssueEvent({ selfGenerated: false, issue: { id: '1', key: 'ORB-1' } });
    expect((await store.getConflictReport('1'))?.findings[0].decisionId).toBe('DT-001');
    await onIssueEvent({ selfGenerated: false, issue: { id: '1', key: 'ORB-1' } });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('skips work items from projects that are not listed, using the payload key or the key prefix', async () => {
    await store.saveSettings({ ...(await store.getSettings()), jiraProjectKeys: ['ORB'] });
    await onIssueEvent({ issue: { id: '2', key: 'ZZZ-2' } });
    await onIssueEvent({ issue: { id: '3', key: 'ORB-3', fields: { project: { key: 'ZZZ' } } } });
    expect(requestJira).not.toHaveBeenCalled();
    requestJira.mockResolvedValue(issueRes(WORK));
    reply([]);
    await onIssueEvent({ issue: { id: '4', key: 'ORB-4' } });
    expect(requestJira).toHaveBeenCalledTimes(1);
  });

  it('does not throw when the check fails', async () => {
    requestJira.mockResolvedValue(jsonRes({}, false));
    await expect(onIssueEvent({ issue: { id: '1', key: 'ORB-1' } })).resolves.toBeUndefined();
  });
});

describe('resolvers', () => {
  const defs: Record<string, (req: unknown) => Promise<any>> = {};
  defineConflict({ define: (name: string, fn: (req: unknown) => Promise<any>) => (defs[name] = fn) } as never);
  const context = { accountId: 'acc-1', extension: { issue: { id: '1', key: 'ORB-1' } } };

  it('getReport hides findings from pages the caller cannot see', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted', '1001'));
    await store.saveDecision(decision('DT-003', 'Accepted', '1003'));
    requestJira.mockResolvedValue(issueRes(WORK));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    reply([
      { decisionId: 'DT-001', confidence: 0.86, reason: 'r', workQuote: 'move order storage to MongoDB' },
      { decisionId: 'DT-003', confidence: 0.32, reason: 'r', workQuote: 'for faster writes' },
    ]);
    const out = await defs['conflict.getReport']({ payload: {}, context });
    // Only the visible accepted decision counts, so hidden decisions do not leak even as a number.
    expect(out.checkedDecisions).toBe(1);
    expect(out.threshold).toBe(0.6);
    expect(out.report.findings.map((f: { decisionId: string }) => f.decisionId)).toEqual(['DT-001']);
    expect((await store.getConflictReport('1'))?.findings).toHaveLength(2);
  });

  it('getReport is disabled without any model call for projects that are not listed', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
    await store.saveSettings({ ...(await store.getSettings()), jiraProjectKeys: ['ZZZ'] });
    for (const name of ['conflict.getReport', 'conflict.recheck']) expect(await defs[name]({ payload: {}, context })).toEqual({ disabled: true, projectKey: 'ORB' });
    expect(chat).not.toHaveBeenCalled();
    expect(requestJira).not.toHaveBeenCalled();
  });

  it('getReport uses the threshold from settings', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
    await store.saveSettings({ ...(await store.getSettings()), conflictThreshold: 0.8 });
    requestJira.mockResolvedValue(issueRes(WORK));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    reply([]);
    expect((await defs['conflict.getReport']({ payload: {}, context })).threshold).toBe(0.8);
  });

  it('respond caps the note at 500 characters for both outcomes', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    for (const outcome of ['Acknowledged', 'Change proposed']) {
      const d = await defs['conflict.respond']({ payload: { decisionId: 'DT-001', outcome, note: 'n'.repeat(900) }, context });
      expect(d.links[0]).toMatchObject({ outcome, note: 'n'.repeat(500) });
    }
  });

  it('respond keeps one link per work item and rejects unknown outcomes', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    await defs['conflict.respond']({ payload: { decisionId: 'DT-001', outcome: 'Acknowledged' }, context });
    const d = await defs['conflict.respond']({ payload: { decisionId: 'DT-001', outcome: 'Change proposed', note: ' later ' }, context });
    expect(d.links).toEqual([expect.objectContaining({ issueKey: 'ORB-1', outcome: 'Change proposed', by: 'acc-1', note: 'later' })]);
    await expect(defs['conflict.respond']({ payload: { decisionId: 'DT-001', outcome: 'Ignored' }, context })).rejects.toThrow();
  });

  it('getReport returns earlier responses for this work item so the panel can show them on reopen', async () => {
    await store.saveDecision({ ...decision('DT-001', 'Accepted'), links: [{ issueKey: 'ORB-1', outcome: 'Acknowledged', by: 'u', at: 'x' }] });
    requestJira.mockResolvedValue(issueRes(WORK));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    reply([{ decisionId: 'DT-001', confidence: 0.9, reason: 'r', workQuote: 'move order storage to MongoDB' }]);
    const out = await defs['conflict.getReport']({ payload: {}, context });
    expect(out.responses).toEqual({ 'DT-001': { outcome: 'Acknowledged', at: 'x' } });
  });

  it('rebuilds a stored report when a decision changed after it was made', async () => {
    requestJira.mockResolvedValue(issueRes(WORK));
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    // Work item created before any decision existed: the trigger stores an empty report.
    await onIssueEvent({ issue: { id: '1', key: 'ORB-1' } });
    expect((await store.getConflictReport('1'))?.findings).toEqual([]);
    await store.saveDecision({ ...decision('DT-001', 'Accepted'), updatedAt: new Date(Date.now() + 1000).toISOString() });
    reply([{ decisionId: 'DT-001', confidence: 0.9, reason: 'r', workQuote: 'move order storage to MongoDB' }]);
    const out = await defs['conflict.getReport']({ payload: {}, context });
    expect(out.report.findings.map((f: { decisionId: string }) => f.decisionId)).toEqual(['DT-001']);
  });

  it('matches a set-aside option by its full name or its leading name word', () => {
    expect(proposes('Move the order tables to MongoDB so writes are faster', 'MongoDB for the order table')).toBe(true);
    expect(proposes('Retry card charges until they succeed', 'Retry until success')).toBe(true);
    expect(proposes('Add a webhook when an order ships', 'GraphQL subscriptions')).toBe(false);
    expect(proposes('Use a queue', 'API')).toBe(false);
  });

  it('respond returns only this work item link and leaves updatedAt, so stored reports stay valid (V9)', async () => {
    const other = { issueKey: 'SEC-9', outcome: 'Change proposed' as const, by: 'u2', at: 'x', note: 'Restricted incident detail' };
    await store.saveDecision({ ...decision('DT-001', 'Accepted'), links: [other] });
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    const d = await defs['conflict.respond']({ payload: { decisionId: 'DT-001', outcome: 'Acknowledged' }, context });
    expect(d.links).toEqual([expect.objectContaining({ issueKey: 'ORB-1', outcome: 'Acknowledged' })]);
    expect(JSON.stringify(d)).not.toContain('Restricted incident detail');
    const stored = (await store.getDecision('DT-001'))!;
    expect(stored.links.map((l) => l.issueKey)).toEqual(['SEC-9', 'ORB-1']);
    expect(stored.updatedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('respond rejects ids that are not decision ids (V9)', async () => {
    requestConfluence.mockResolvedValue(jsonRes({ results: [{ id: '1001' }] }));
    await expect(defs['conflict.respond']({ payload: { decisionId: 'settings', outcome: 'Acknowledged' }, context })).rejects.toThrow('Decision not found');
  });

  it('the issue trigger skips the model once the daily background budget is used up (V9)', async () => {
    await store.saveDecision(decision('DT-001', 'Accepted'));
    requestJira.mockResolvedValue(issueRes(WORK));
    kvsData.set('budget:background', { day: new Date().toISOString().slice(0, 10), used: store.DAILY_BACKGROUND_SCANS });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await onIssueEvent({ issue: { id: '1', key: 'ORB-1' } });
    warn.mockRestore();
    expect(chat).not.toHaveBeenCalled();
    expect(await store.getConflictReport('1')).toBeUndefined();
  });
});

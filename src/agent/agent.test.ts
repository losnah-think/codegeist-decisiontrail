import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { ConflictFinding, Decision } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());

const visiblePages = new Set<string>();
let accessFails = false;
vi.mock('../shared/access', () => ({
  onlyVisible: vi.fn(async <T extends { evidence: { pageId: string } }>(items: T[]) => {
    if (accessFails) throw new Error('Page access check failed (401)');
    return items.filter((i) => visiblePages.has(i.evidence.pageId));
  }),
}));

const checkText = vi.fn<(text: string, decisions: Decision[]) => Promise<ConflictFinding[]>>();
vi.mock('../conflict/check', () => ({ checkText: (t: string, d: Decision[]) => checkText(t, d) }));

const { __data } = (await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> };
const { saveDecision } = await import('../shared/store');
const { searchDecisions, getDecisionAction, checkAgainstDecisions } = await import('./index');

function decision(id: string, pageId: string, over: Partial<Decision> = {}): Decision {
  return {
    id,
    title: `Decision ${id}`,
    statement: 'A statement.',
    rationale: 'A reason.',
    alternatives: [],
    topics: [],
    status: 'Accepted',
    evidence: { pageId, pageTitle: `Page ${pageId}`, blockIndex: 0, quote: `Quote for ${id}` },
    confirmedBy: 'acc-1',
    createdAt: `2026-12-0${id.slice(-1)}T00:00:00Z`,
    updatedAt: '2026-12-10T00:00:00Z',
    history: [],
    links: [],
    ...over,
  };
}

beforeEach(async () => {
  __data.clear();
  visiblePages.clear();
  accessFails = false;
  checkText.mockReset();
  visiblePages.add('p1');
  await saveDecision(decision('DT-001', 'p1', { title: 'Use PostgreSQL for order data', topics: ['database'] }));
  await saveDecision(decision('DT-002', 'p1', { title: 'Card payments go through one provider', topics: ['payments'], status: 'Proposed' }));
  await saveDecision(
    decision('DT-003', 'p1', { title: 'Weekly release train', statement: 'Releases ship on Tuesdays, payments team included.' }),
  );
  await saveDecision(decision('DT-004', 'hidden', { title: 'Secret payments vendor', topics: ['payments'] }));
});

describe('searchDecisions', () => {
  it('never returns decisions from pages the user cannot view', async () => {
    const res = await searchDecisions({ query: 'payments' });
    expect(res.decisions.map((d) => d.id)).not.toContain('DT-004');
    const all = await searchDecisions({});
    expect(all.decisions.map((d) => d.id)).toEqual(['DT-003', 'DT-002', 'DT-001']);
  });

  it('ranks a title or topic match above a body match', async () => {
    const res = await searchDecisions({ query: 'payment' });
    expect(res.decisions.map((d) => d.id)).toEqual(['DT-002', 'DT-003']);
    expect(res.decisions[0].source).toEqual({ pageTitle: 'Page p1', quote: 'Quote for DT-002', pageId: 'p1' });
  });

  it('filters by status and ignores an invalid status', async () => {
    expect((await searchDecisions({ status: 'proposed' })).decisions.map((d) => d.id)).toEqual(['DT-002']);
    expect((await searchDecisions({ status: 'Maybe' })).decisions).toHaveLength(3);
  });

  it('fails closed when page access cannot be confirmed', async () => {
    accessFails = true;
    const res = await searchDecisions({ query: 'payments' });
    expect(res.decisions).toEqual([]);
    expect(res.message).toMatch(/could not confirm/);
  });
});

describe('getDecisionAction', () => {
  it('rejects ids that are not DT-nnn', async () => {
    for (const decisionId of ['7', 'DT-7', 'decision:DT-001', '', undefined]) {
      expect(await getDecisionAction({ decisionId })).toEqual({ error: 'Decision ids look like DT-007.' });
    }
  });

  it('normalises case and adds the titles of linked decisions', async () => {
    await saveDecision(decision('DT-005', 'p1', { supersedes: 'DT-001', status: 'Accepted' }));
    const res = await getDecisionAction({ decisionId: ' dt-005 ' });
    expect(res).toMatchObject({ id: 'DT-005', supersedesTitle: 'Use PostgreSQL for order data' });
  });

  it('answers a hidden decision like a missing one', async () => {
    const hidden = await getDecisionAction({ decisionId: 'DT-004' });
    const missing = await getDecisionAction({ decisionId: 'DT-999' });
    expect(hidden).toEqual({ error: 'No decision DT-004 that you can view.' });
    expect(missing).toEqual({ error: 'No decision DT-999 that you can view.' });
  });
});

describe('checkAgainstDecisions', () => {
  it('rejects an empty or oversized plan without calling the engine', async () => {
    expect(await checkAgainstDecisions({ plan: '   ' })).toHaveProperty('error');
    expect(await checkAgainstDecisions({})).toHaveProperty('error');
    expect(await checkAgainstDecisions({ plan: 'x'.repeat(4001) })).toHaveProperty('error');
    expect(checkText).not.toHaveBeenCalled();
  });

  it('sends only visible decisions to the engine and shapes findings', async () => {
    const d1 = decision('DT-001', 'p1');
    checkText.mockResolvedValue([
      { decisionId: 'DT-001', decisionTitle: 'Use PostgreSQL', confidence: 0.874, reason: 'Moves orders to MongoDB.', workQuote: 'store orders in MongoDB', evidence: d1.evidence },
      { decisionId: 'DT-003', decisionTitle: 'Weekly release train', confidence: 0.3, reason: 'Weak.', workQuote: 'ship', evidence: d1.evidence },
    ]);
    const res = await checkAgainstDecisions({ plan: '  We will store orders in MongoDB and ship Friday.  ' });

    const [text, sent] = checkText.mock.calls[0];
    expect(text).toBe('We will store orders in MongoDB and ship Friday.');
    expect(sent.map((d) => d.id)).toEqual(['DT-001', 'DT-002', 'DT-003']);
    expect(res.findings).toEqual([
      {
        decisionId: 'DT-001',
        title: 'Use PostgreSQL',
        confidencePercent: 87,
        reason: 'Moves orders to MongoDB.',
        clashingWords: 'store orders in MongoDB',
        source: { quote: 'Quote for DT-001', pageTitle: 'Page p1' },
      },
    ]);
    expect(res.summary).toBe('This plan conflicts with 1 accepted decision: DT-001.');
  });

  it('says so when nothing conflicts', async () => {
    checkText.mockResolvedValue([]);
    expect(await checkAgainstDecisions({ plan: 'Rename a button.' })).toEqual({
      findings: [],
      summary: 'No accepted decision conflicts with this plan.',
    });
  });
});

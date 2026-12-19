import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const reportPersonalData = vi.fn();
vi.mock('@forge/api', () => ({ privacy: { reportPersonalData } }));

const { reportPersonalData: run, storedAccounts } = await import('./index');
const store = await import('../shared/store');

const decision = (id: string, over: Partial<Decision> = {}): Decision => ({
  id,
  title: 't',
  statement: 's',
  rationale: 'r',
  alternatives: [],
  topics: [],
  status: 'Accepted',
  evidence: { pageId: '1', pageTitle: 'p', blockIndex: 0, quote: 'q' },
  confirmedBy: 'acc-a',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  history: [],
  links: [],
  ...over,
});

const kvsData = ((await import('@forge/kvs')) as unknown as { __data: Map<string, unknown> }).__data;

beforeEach(() => {
  reportPersonalData.mockReset();
  kvsData.clear();
});

describe('storedAccounts', () => {
  it('reports each account once with the oldest time it was stored, and never the unknown placeholder', () => {
    const got = storedAccounts([
      decision('DT-001', {
        history: [
          { at: '2026-12-12T00:00:00.000Z', by: 'acc-b', action: 'status' },
          { at: '2026-12-09T00:00:00.000Z', by: 'acc-a', action: 'edited' },
          { at: '2026-12-13T00:00:00.000Z', by: 'unknown', action: 'status' },
        ],
      }),
      decision('DT-002', { confirmedBy: 'acc-b', createdAt: '2026-12-11T00:00:00.000Z', links: [{ issueKey: 'ORB-1', outcome: 'Acknowledged', by: 'acc-c', at: '2026-12-14T00:00:00.000Z' }] }),
    ]);
    expect(Object.fromEntries(got)).toEqual({
      'acc-a': '2026-12-09T00:00:00.000Z',
      'acc-b': '2026-12-11T00:00:00.000Z',
      'acc-c': '2026-12-14T00:00:00.000Z',
    });
  });
});

describe('reportPersonalData', () => {
  it('erases a closed account and the notes it wrote, and leaves everyone else alone', async () => {
    await store.saveDecision(
      decision('DT-001', {
        history: [
          { at: '2026-12-11T00:00:00.000Z', by: 'acc-a', action: 'status', note: 'my reason' },
          { at: '2026-12-12T00:00:00.000Z', by: 'acc-b', action: 'status', note: 'keep me' },
          { at: '2026-12-12T01:00:00.000Z', by: 'acc-a', action: 'superseded', note: 'Replaced by DT-002' },
        ],
        links: [{ issueKey: 'ORB-1', outcome: 'Change proposed', by: 'acc-a', at: '2026-12-13T00:00:00.000Z', note: 'my link note' }],
      }),
    );
    await store.saveDecision(decision('DT-002', { confirmedBy: 'acc-b' }));
    reportPersonalData.mockResolvedValue([
      { accountId: 'acc-a', status: 'closed' },
      { accountId: 'acc-b', status: 'updated' },
    ]);

    await run();

    expect(reportPersonalData).toHaveBeenCalledWith(
      expect.arrayContaining([
        { accountId: 'acc-a', updatedAt: '2026-12-10T00:00:00.000Z' },
        { accountId: 'acc-b', updatedAt: '2026-12-10T00:00:00.000Z' },
      ]),
    );
    const one = await store.getDecision('DT-001');
    expect(one?.confirmedBy).toBe('unknown');
    expect(one?.history).toEqual([
      { at: '2026-12-11T00:00:00.000Z', by: 'unknown', action: 'status' },
      { at: '2026-12-12T00:00:00.000Z', by: 'acc-b', action: 'status', note: 'keep me' },
      { at: '2026-12-12T01:00:00.000Z', by: 'unknown', action: 'superseded', note: 'Replaced by DT-002' },
    ]);
    expect(one?.links).toEqual([{ issueKey: 'ORB-1', outcome: 'Change proposed', by: 'unknown', at: '2026-12-13T00:00:00.000Z' }]);
    expect((await store.getDecision('DT-002'))?.confirmedBy).toBe('acc-b');
  });

  it('changes nothing and logs no account ids when the report fails', async () => {
    await store.saveDecision(decision('DT-001'));
    reportPersonalData.mockRejectedValue({ status: 500, body: 'acc-a' });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(run()).rejects.toThrow('personal data report failed');

    expect(log).toHaveBeenCalledWith('personal data report failed', 500);
    expect(JSON.stringify(log.mock.calls)).not.toContain('acc-a');
    expect((await store.getDecision('DT-001'))?.confirmedBy).toBe('acc-a');
    expect(await store.getLastPrivacyReport()).toBeUndefined();
    log.mockRestore();
  });

  it('still erases closed accounts from the batches that succeeded when another batch fails', async () => {
    for (let i = 0; i < 91; i++) await store.saveDecision(decision(`DT-${String(i).padStart(3, '0')}`, { confirmedBy: `acc-${String(i).padStart(3, '0')}` }));
    reportPersonalData.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce([{ accountId: 'acc-090', status: 'closed' }]);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(run()).rejects.toThrow('personal data report failed');

    expect(reportPersonalData.mock.calls.map(([batch]) => batch.length)).toEqual([90, 1]);
    expect((await store.getDecision('DT-090'))?.confirmedBy).toBe('unknown');
    expect((await store.getDecision('DT-000'))?.confirmedBy).toBe('acc-000');
    vi.mocked(console.error).mockRestore();
  });

  it('waits as told by Retry-After on a rate limit and tries the batch once more', async () => {
    await store.saveDecision(decision('DT-001'));
    reportPersonalData.mockRejectedValueOnce({ status: 429, headers: { get: () => '0' } }).mockResolvedValueOnce([]);

    await run();

    expect(reportPersonalData).toHaveBeenCalledTimes(2);
    expect(await store.getLastPrivacyReport()).toBeDefined();
  });

  it('skips a run that comes less than six days after the last report', async () => {
    await store.saveDecision(decision('DT-001'));
    await store.saveLastPrivacyReport(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString());

    await run();

    expect(reportPersonalData).not.toHaveBeenCalled();
  });
});

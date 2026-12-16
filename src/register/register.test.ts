import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision, DecisionStatus } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const hidden = new Set<string>();
vi.mock('../shared/access', () => ({
  onlyVisible: async <T extends { evidence: { pageId: string } }>(items: T[]) => items.filter((i) => !hidden.has(i.evidence.pageId)),
}));

const { defineRegister } = await import('./index');
const store = await import('../shared/store');

const handlers = new Map<string, (req: any) => Promise<any>>();
defineRegister({ define: (n: string, fn: any) => void handlers.set(n, fn) } as never);
const call = (name: string, payload: object) => handlers.get(name)!({ payload, context: { accountId: 'acc-1' } });

const make = (id: string, status: DecisionStatus, pageId = `p-${id}`): Decision => ({
  id, title: `Decision ${id}`, statement: 's', rationale: 'r', alternatives: [], topics: [], status,
  evidence: { pageId, pageTitle: 'Notes', blockIndex: 0, quote: 'q' },
  confirmedBy: 'acc-0', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', history: [], links: [],
});

beforeEach(async () => {
  hidden.clear();
  for (const d of [make('DT-001', 'Proposed'), make('DT-002', 'Accepted'), make('DT-003', 'Accepted'), make('DT-004', 'Rejected'), make('DT-005', 'Accepted', 'secret')]) await store.saveDecision(d);
});

describe('visibility', () => {
  it('lists and gets only decisions whose page the caller can see', async () => {
    hidden.add('secret');
    expect((await call('register.list', {})).map((d: Decision) => d.id)).toEqual(['DT-001', 'DT-002', 'DT-003', 'DT-004']);
    await expect(call('register.get', { id: 'DT-005' })).rejects.toThrow('Decision not found');
    await expect(call('register.get', { id: 'DT-999' })).rejects.toThrow('Decision not found');
    expect((await call('register.get', { id: 'DT-001' })).id).toBe('DT-001');
  });

  it('refuses changes to hidden decisions', async () => {
    hidden.add('secret');
    await expect(call('register.setStatus', { id: 'DT-005', status: 'Rejected' })).rejects.toThrow('Decision not found');
    await expect(call('register.supersede', { id: 'DT-005', byId: 'DT-002' })).rejects.toThrow('Decision not found');
    expect((await store.getDecision('DT-005'))!.status).toBe('Accepted');
  });
});

describe('register.setStatus', () => {
  it.each([
    ['DT-001', 'Accepted'], ['DT-001', 'Rejected'], ['DT-002', 'Rejected'], ['DT-004', 'Proposed'],
  ] as const)('allows %s to %s and records history', async (id, status) => {
    const from = (await store.getDecision(id))!.status;
    const d = await call('register.setStatus', { id, status, note: 'why' });
    expect(d.status).toBe(status);
    expect(d.history.at(-1)).toMatchObject({ by: 'acc-1', action: 'status', from, to: status, note: 'why' });
    expect((await store.getDecision(id))!.status).toBe(status);
  });

  it.each([
    ['DT-001', 'Proposed'], ['DT-001', 'Superseded'], ['DT-002', 'Accepted'], ['DT-002', 'Proposed'],
    ['DT-002', 'Superseded'], ['DT-004', 'Accepted'], ['DT-004', 'Superseded'],
  ] as const)('forbids %s to %s', async (id, status) => {
    await expect(call('register.setStatus', { id, status })).rejects.toThrow('Cannot move');
  });

  it('forbids leaving Superseded', async () => {
    await store.saveDecision({ ...make('DT-006', 'Superseded') });
    await expect(call('register.setStatus', { id: 'DT-006', status: 'Rejected' })).rejects.toThrow('Cannot move');
  });
});

describe('register.supersede', () => {
  it('links both decisions and writes history on both', async () => {
    const { old, next } = await call('register.supersede', { id: 'DT-002', byId: 'DT-003' });
    expect(old).toMatchObject({ status: 'Superseded', supersededBy: 'DT-003' });
    expect(next).toMatchObject({ status: 'Accepted', supersedes: 'DT-002' });
    expect(old.history.at(-1)).toMatchObject({ action: 'superseded', from: 'Accepted', to: 'Superseded' });
    expect(next.history.at(-1)).toMatchObject({ action: 'superseded' });
    expect((await store.getDecision('DT-002'))!.status).toBe('Superseded');
    expect((await store.getDecision('DT-003'))!.supersedes).toBe('DT-002');
  });

  it('rejects itself, non-Accepted and unknown decisions without changing anything', async () => {
    await expect(call('register.supersede', { id: 'DT-002', byId: 'DT-002' })).rejects.toThrow('itself');
    await expect(call('register.supersede', { id: 'DT-001', byId: 'DT-002' })).rejects.toThrow('Accepted');
    await expect(call('register.supersede', { id: 'DT-002', byId: 'DT-004' })).rejects.toThrow('Accepted');
    await expect(call('register.supersede', { id: 'DT-002', byId: 'DT-999' })).rejects.toThrow('not found');
    expect((await store.getDecision('DT-002'))!.status).toBe('Accepted');
  });
});

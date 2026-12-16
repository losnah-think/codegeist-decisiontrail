import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import type { Decision, DecisionStatus } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const hidden = new Set<string>();
const readOnly = new Set<string>();
vi.mock('../shared/access', () => ({
  onlyVisible: async <T extends { evidence: { pageId: string } }>(items: T[]) => items.filter((i) => !hidden.has(i.evidence.pageId)),
  requireEditable: async (ids: string[]) => {
    if (ids.some((id) => readOnly.has(id))) throw new Error('Only people who can edit the source page can change its decisions');
  },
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
  readOnly.clear();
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

describe('register.update', () => {
  const fields = { title: ' New title ', topics: ['API', 'api2'], decidedBy: 'Mina', decidedOn: '2026-11-03', alternatives: [{ option: 'A', whyNot: 'b' }] };

  it('edits allowed fields on Proposed and Accepted decisions and records which ones changed', async () => {
    for (const id of ['DT-001', 'DT-002']) {
      const d = await call('register.update', { id, fields });
      expect(d).toMatchObject({ title: 'New title', topics: ['api', 'api2'], decidedBy: 'Mina', decidedOn: '2026-11-03', status: expect.any(String), evidence: { quote: 'q' } });
      expect(d.history.at(-1)).toMatchObject({ action: 'edited', by: 'acc-1', note: 'title, topics, decided by, decided on, set-aside options' });
      expect((await store.getDecision(id))!.title).toBe('New title');
    }
  });

  it('records only fields that changed and skips a no-op edit', async () => {
    const d = await call('register.update', { id: 'DT-001', fields: { title: 'Decision DT-001', statement: 'x' } });
    expect(d.history.at(-1).note).toBe('statement');
    const again = await call('register.update', { id: 'DT-001', fields: { statement: 'x' } });
    expect(again.history).toHaveLength(1);
  });

  it('clears optional fields with an empty value', async () => {
    await call('register.update', { id: 'DT-001', fields });
    const d = await call('register.update', { id: 'DT-001', fields: { decidedBy: '', decidedOn: '' } });
    expect(d.decidedBy).toBeUndefined();
    expect(d.decidedOn).toBeUndefined();
  });

  it.each([
    ['status', { status: 'Accepted' }], ['id', { id: 'DT-9' }], ['evidence', { evidence: {} }], ['history', { history: [] }],
    ['links', { links: [] }], ['supersededBy', { supersededBy: 'DT-1' }], ['__proto__', JSON.parse('{"__proto__": {}}')],
  ])('rejects the non-editable field %s', async (_n, f) => {
    await expect(call('register.update', { id: 'DT-001', fields: f })).rejects.toThrow('cannot be edited');
  });

  it.each([
    [{ title: 'x'.repeat(121) }], [{ statement: 'x'.repeat(401) }], [{ rationale: 'x'.repeat(801) }], [{ decidedBy: 'x'.repeat(81) }],
    [{ title: ' ' }], [{ title: 5 }], [{ topics: 'api' }], [{ topics: ['a', 'b', 'c', 'd', 'e', 'f'] }], [{ topics: ['a', 'A'] }],
    [{ topics: ['x'.repeat(31)] }], [{ alternatives: Array(6).fill({ option: 'a', whyNot: '' }) }],
    [{ alternatives: [{ option: 'x'.repeat(81), whyNot: '' }] }], [{ alternatives: [{ option: 'a', whyNot: 'x'.repeat(301) }] }],
    [{ alternatives: [{ option: 'a', whyNot: '', extra: 1 }] }], [{ decidedOn: '03/11/2026' }], [{ decidedOn: '2026-02-30' }], [{}], [null],
  ])('rejects invalid fields %j', async (f) => {
    await expect(call('register.update', { id: 'DT-001', fields: f })).rejects.toThrow();
    expect((await store.getDecision('DT-001'))!.history).toHaveLength(0);
  });

  it('refuses Rejected and Superseded decisions', async () => {
    await expect(call('register.update', { id: 'DT-004', fields: { title: 'x' } })).rejects.toThrow('cannot be edited');
    await store.saveDecision({ ...make('DT-006', 'Superseded') });
    await expect(call('register.update', { id: 'DT-006', fields: { title: 'x' } })).rejects.toThrow('cannot be edited');
  });

  it('answers Decision not found for hidden and unknown ids', async () => {
    hidden.add('secret');
    await expect(call('register.update', { id: 'DT-005', fields: { title: 'x' } })).rejects.toThrow('Decision not found');
    await expect(call('register.update', { id: 'DT-999', fields: { title: 'x' } })).rejects.toThrow('Decision not found');
  });

  it('caps history at 100 entries', async () => {
    const d = make('DT-007', 'Accepted');
    d.history = Array.from({ length: 100 }, (_, i) => ({ at: 'x', by: 'a', action: 'edited' as const, note: `n${i}` }));
    await store.saveDecision(d);
    const out = await call('register.update', { id: 'DT-007', fields: { title: 'y' } });
    expect(out.history).toHaveLength(100);
    expect(out.history.at(-1).note).toBe('title');
  });
});

describe('V9: changes need edit rights on the source page', () => {
  it('refuses status changes, edits and supersedes from people who can only view the page', async () => {
    readOnly.add('p-DT-002');
    await expect(call('register.setStatus', { id: 'DT-002', status: 'Rejected' })).rejects.toThrow('can edit the source page');
    await expect(call('register.update', { id: 'DT-002', fields: { title: 'x' } })).rejects.toThrow('can edit the source page');
    await expect(call('register.supersede', { id: 'DT-002', byId: 'DT-003' })).rejects.toThrow('can edit the source page');
    await expect(call('register.supersede', { id: 'DT-003', byId: 'DT-002' })).rejects.toThrow('can edit the source page');
    const d = (await store.getDecision('DT-002'))!;
    expect(d).toMatchObject({ status: 'Accepted', title: 'Decision DT-002', history: [] });
    expect((await store.getDecision('DT-003'))!.supersedes).toBeUndefined();
  });

  it('still lets viewers read the decision', async () => {
    readOnly.add('p-DT-002');
    expect((await call('register.get', { id: 'DT-002' })).id).toBe('DT-002');
  });

  it('rejects ids that are not decision ids before touching storage', async () => {
    await expect(call('register.get', { id: 'seq:decision' })).rejects.toThrow('Decision not found');
    await expect(call('register.get', { id: '../DT-001' })).rejects.toThrow('Decision not found');
  });
});

describe('V9: Jira notes stay out of register replies', () => {
  it('drops link notes from list, get and change replies but keeps them stored', async () => {
    const link = { issueKey: 'SEC-9', outcome: 'Change proposed' as const, by: 'acc-2', at: 'x', note: 'Restricted incident detail' };
    await store.saveDecision({ ...make('DT-002', 'Accepted'), links: [link] });
    const replies = [
      (await call('register.list', {})).find((d: Decision) => d.id === 'DT-002'),
      await call('register.get', { id: 'DT-002' }),
      await call('register.update', { id: 'DT-002', fields: { title: 'New' } }),
      await call('register.setStatus', { id: 'DT-002', status: 'Rejected' }),
    ];
    for (const d of replies) expect(d.links).toEqual([{ issueKey: 'SEC-9', outcome: 'Change proposed', by: 'acc-2', at: 'x' }]);
    expect((await store.getDecision('DT-002'))!.links[0].note).toBe('Restricted incident detail');
  });
});

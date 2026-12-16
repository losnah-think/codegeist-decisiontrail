import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeKvsModule } from '../shared/testing/fakeKvs';
import { DEFAULT_SETTINGS, type Settings } from '../shared/types';

vi.mock('@forge/kvs', () => fakeKvsModule());
const requestConfluence = vi.fn();
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestConfluence }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
}));

const { defineSettings, NOT_ADMIN } = await import('./index');
const store = await import('../shared/store');

const handlers = new Map<string, (req: any) => Promise<any>>();
defineSettings({ define: (n: string, fn: any) => void handlers.set(n, fn) } as never);
const call = (name: string, payload: object = {}, moduleKey = 'dt-settings') => handlers.get(name)!({ payload, context: { moduleKey } });

const json = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
const ADMIN_OPS = { operations: [{ operation: 'use', targetType: 'application' }, { operation: 'administer', targetType: 'application' }] };
let userAnswer: () => unknown;
let spaces: string[];
const valid: Settings = { watchedSpaceKeys: ['orbit'], jiraProjectKeys: ['orb'], conflictThreshold: 0.7, autoDetect: false };

beforeEach(async () => {
  await store.saveSettings({ ...DEFAULT_SETTINGS, watchedSpaceKeys: ['SECRET'] });
  userAnswer = () => json(ADMIN_OPS);
  spaces = ['ORBIT', 'PLAN'];
  requestConfluence.mockReset();
  requestConfluence.mockImplementation(async (path: string) => {
    if (path.startsWith('/wiki/rest/api/user/current')) return userAnswer();
    const keys = new URL(path, 'https://x').searchParams.get('keys')!.split(',');
    return json({ results: spaces.filter((k) => keys.includes(k)).map((key, i) => ({ id: String(i), key })) });
  });
});

describe('authorization', () => {
  it('denies calls from any other module without asking Confluence', async () => {
    await expect(call('settings.save', { settings: valid }, 'dt-register')).rejects.toThrow(NOT_ADMIN);
    expect(await call('settings.get', {}, 'dt-register')).toEqual({ canEdit: false });
    expect(requestConfluence).not.toHaveBeenCalled();
  });

  it.each([
    ['non-admin', () => json({ operations: [{ operation: 'use', targetType: 'application' }, { operation: 'administer', targetType: 'space' }] })],
    ['no operations', () => json({})],
    ['403 answer', () => json({}, 403)],
    ['network error', () => Promise.reject(new Error('boom'))],
    ['broken body', () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } })],
  ])('denies when the admin check says %s', async (_label, answer) => {
    userAnswer = answer;
    await expect(call('settings.save', { settings: valid })).rejects.toThrow(NOT_ADMIN);
    expect(await call('settings.get')).toEqual({ canEdit: false });
    expect((await store.getSettings()).watchedSpaceKeys).toEqual(['SECRET']);
  });

  it('asks Confluence as the user for operations', async () => {
    await call('settings.get');
    expect(requestConfluence).toHaveBeenCalledWith('/wiki/rest/api/user/current?expand=operations');
  });

  it('gives admins the full settings', async () => {
    expect(await call('settings.get')).toEqual({ canEdit: true, settings: { ...DEFAULT_SETTINGS, watchedSpaceKeys: ['SECRET'] } });
  });
});

describe('settings.save validation', () => {
  it('normalises, checks spaces and persists', async () => {
    const saved = await call('settings.save', { settings: { ...valid, watchedSpaceKeys: [' orbit ', 'PLAN', 'ORBIT'] } });
    expect(saved).toEqual({ watchedSpaceKeys: ['ORBIT', 'PLAN'], jiraProjectKeys: ['ORB'], conflictThreshold: 0.7, autoDetect: false });
    expect(await store.getSettings()).toEqual(saved);
    expect(requestConfluence).toHaveBeenCalledWith('/wiki/api/v2/spaces?keys=ORBIT,PLAN&limit=20');
  });

  it('skips the space lookup when no spaces are watched', async () => {
    await call('settings.save', { settings: { ...valid, watchedSpaceKeys: [] } });
    expect(requestConfluence).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['bad space key', { watchedSpaceKeys: ['OR-BIT'] }, '"OR-BIT" is not a valid key'],
    ['empty space key', { watchedSpaceKeys: [''] }, 'is not a valid key'],
    ['non-string key', { watchedSpaceKeys: [42] }, 'must be a list'],
    ['too many spaces', { watchedSpaceKeys: Array.from({ length: 21 }, (_, i) => `S${i}`) }, 'at most 20'],
    ['bad project key', { jiraProjectKeys: ['1ORB'] }, '"1ORB" is not a valid key'],
    ['long project key', { jiraProjectKeys: ['ABCDEFGHIJK'] }, 'is not a valid key'],
    ['one-letter project key', { jiraProjectKeys: ['A'] }, 'is not a valid key'],
    ['too many projects', { jiraProjectKeys: Array.from({ length: 21 }, (_, i) => `P${i}`) }, 'at most 20'],
    ['threshold too low', { conflictThreshold: 0.29 }, 'between 30% and 95%'],
    ['threshold too high', { conflictThreshold: 0.96 }, 'between 30% and 95%'],
    ['threshold not a number', { conflictThreshold: '0.5' }, 'between 30% and 95%'],
    ['threshold NaN', { conflictThreshold: Number.NaN }, 'between 30% and 95%'],
    ['autoDetect not boolean', { autoDetect: 'yes' }, 'true or false'],
    ['missing field', { autoDetect: undefined }, 'true or false'],
    ['unknown field', { isAdmin: true }, 'Unknown settings: isAdmin'],
    ['non-existent space', { watchedSpaceKeys: ['ORBIT', 'GHOST'] }, 'Space not found or not visible to you: GHOST'],
  ])('rejects %s', async (_label, patch, message) => {
    await expect(call('settings.save', { settings: { ...valid, ...patch } })).rejects.toThrow(message);
    expect((await store.getSettings()).watchedSpaceKeys).toEqual(['SECRET']);
  });

  it('rejects a missing settings object', async () => {
    await expect(call('settings.save', {})).rejects.toThrow('Settings are missing');
  });

  it('fails closed when the space lookup errors', async () => {
    requestConfluence.mockImplementation(async (path: string) => (path.includes('user/current') ? json(ADMIN_OPS) : json({}, 500)));
    await expect(call('settings.save', { settings: valid })).rejects.toThrow('Could not check spaces (500)');
    expect((await store.getSettings()).watchedSpaceKeys).toEqual(['SECRET']);
  });
});

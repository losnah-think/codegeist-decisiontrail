import api, { route } from '@forge/api';
import type Resolver from '@forge/resolver';
import { getSettings, saveSettings } from '../shared/store';
import type { Settings } from '../shared/types';

type Req<T> = { payload: T; context: { moduleKey?: string } };

export const NOT_ADMIN = 'Only Confluence administrators can change DecisionTrail settings.';
const MAX_KEYS = 20;
const SPACE_KEY = /^[A-Z0-9]{1,255}$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9]{1,9}$/;
const FIELDS: (keyof Settings)[] = ['watchedSpaceKeys', 'jiraProjectKeys', 'conflictThreshold', 'autoDetect'];

/** True only when Confluence itself says the caller may administer the site; any error or odd answer is a no. */
async function isConfluenceAdmin(): Promise<boolean> {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/rest/api/user/current?expand=operations`);
    if (!res.ok) return false;
    const body = (await res.json()) as { operations?: unknown };
    return Array.isArray(body.operations) && body.operations.some((o) => o?.operation === 'administer' && o?.targetType === 'application');
  } catch {
    return false;
  }
}

// Every DecisionTrail screen shares this resolver, so the module check stops calls from other screens and the REST check stops non-admins.
const canEdit = async (context: Req<unknown>['context']) => context?.moduleKey === 'dt-settings' && (await isConfluenceAdmin());

function keyList(value: unknown, label: string, pattern: RegExp): string[] {
  if (!Array.isArray(value) || value.some((k) => typeof k !== 'string')) throw new Error(`${label} must be a list of keys`);
  const keys = [...new Set((value as string[]).map((k) => k.trim().toUpperCase()))];
  if (keys.length > MAX_KEYS) throw new Error(`${label}: at most ${MAX_KEYS} keys`);
  const bad = keys.find((k) => !pattern.test(k));
  if (bad !== undefined) throw new Error(`${label}: "${bad}" is not a valid key`);
  return keys;
}

/** Throws unless every key is a space the admin can read; fails closed when Confluence cannot answer. */
async function requireReadableSpaces(keys: string[]) {
  if (!keys.length) return;
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${keys.join(',')}&limit=${MAX_KEYS}`);
  if (!res.ok) throw new Error(`Could not check spaces (${res.status})`);
  const body = (await res.json()) as { results?: { key?: string }[] };
  const found = new Set((body.results ?? []).map((s) => s.key));
  const missing = keys.filter((k) => !found.has(k));
  if (missing.length) throw new Error(`Space not found or not visible to you: ${missing.join(', ')}`);
}

export async function validateSettings(input: unknown): Promise<Settings> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Settings are missing');
  const s = input as Record<string, unknown>;
  const unknown = Object.keys(s).filter((k) => !FIELDS.includes(k as keyof Settings));
  if (unknown.length) throw new Error(`Unknown settings: ${unknown.join(', ')}`);
  if (typeof s.autoDetect !== 'boolean') throw new Error('autoDetect must be true or false');
  const t = s.conflictThreshold;
  if (typeof t !== 'number' || !Number.isFinite(t) || t < 0.3 || t > 0.95) throw new Error('Warning threshold must be between 30% and 95%');
  const watchedSpaceKeys = keyList(s.watchedSpaceKeys, 'Watched spaces', SPACE_KEY);
  const jiraProjectKeys = keyList(s.jiraProjectKeys, 'Jira projects', PROJECT_KEY);
  await requireReadableSpaces(watchedSpaceKeys);
  return { watchedSpaceKeys, jiraProjectKeys, conflictThreshold: t, autoDetect: s.autoDetect };
}

export function defineSettings(resolver: Resolver) {
  // Non-admins get no settings: watched space keys can reveal private space names.
  resolver.define('settings.get', async ({ context }: Req<unknown>) =>
    (await canEdit(context)) ? { canEdit: true, settings: await getSettings() } : { canEdit: false },
  );

  resolver.define('settings.save', async ({ payload, context }: Req<{ settings?: unknown }>) => {
    if (!(await canEdit(context))) throw new Error(NOT_ADMIN);
    const settings = await validateSettings(payload?.settings);
    await saveSettings(settings);
    return settings;
  });
}

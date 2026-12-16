import type { Alternative, Decision } from '../shared/types';

export type EditPatch = Partial<Pick<Decision, 'title' | 'statement' | 'rationale' | 'topics' | 'alternatives' | 'decidedBy' | 'decidedOn'>>;

export const EDITABLE_STATUSES = ['Proposed', 'Accepted'];

const TEXT_LIMITS = { title: 120, statement: 400, rationale: 800, decidedBy: 80 } as const;

function text(name: string, v: unknown, max: number, required: boolean): string {
  if (typeof v !== 'string') throw new Error(`${name} must be text`);
  const s = v.trim();
  if (required && !s) throw new Error(`${name} cannot be empty`);
  if (s.length > max) throw new Error(`${name} is longer than ${max} characters`);
  return s;
}

function topics(v: unknown): string[] {
  if (!Array.isArray(v)) throw new Error('topics must be a list');
  const out = v.map((t) => text('topic', t, 30, true).toLowerCase());
  if (new Set(out).size !== out.length) throw new Error('topics must be unique');
  if (out.length > 5) throw new Error('topics allow at most 5 entries');
  return out;
}

function alternatives(v: unknown): Alternative[] {
  if (!Array.isArray(v)) throw new Error('alternatives must be a list');
  if (v.length > 5) throw new Error('alternatives allow at most 5 entries');
  return v.map((a) => {
    if (!a || typeof a !== 'object') throw new Error('alternative must be an object');
    const { option, whyNot, ...rest } = a as Record<string, unknown>;
    if (Object.keys(rest).length) throw new Error('alternative has unknown fields');
    return { option: text('alternative option', option, 80, true), whyNot: text('alternative reason', whyNot, 300, false) };
  });
}

function decidedOn(v: unknown): string {
  const s = text('decidedOn', v, 10, false);
  const d = new Date(`${s}T00:00:00Z`);
  if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s)) throw new Error('decidedOn must be YYYY-MM-DD');
  return s;
}

/** Checks an edit request and returns only the whitelisted, normalised fields. Throws on anything else. */
export function parseEdit(fields: unknown): EditPatch {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('fields must be an object');
  const f = fields as Record<string, unknown>;
  const keys = Object.keys(f);
  if (!keys.length) throw new Error('No fields to change');
  const patch: EditPatch = {};
  for (const k of keys) {
    if (k === 'title' || k === 'statement' || k === 'rationale') patch[k] = text(k, f[k], TEXT_LIMITS[k], true);
    else if (k === 'decidedBy') patch.decidedBy = text(k, f[k], TEXT_LIMITS[k], false);
    else if (k === 'decidedOn') patch.decidedOn = decidedOn(f[k]);
    else if (k === 'topics') patch.topics = topics(f[k]);
    else if (k === 'alternatives') patch.alternatives = alternatives(f[k]);
    else throw new Error(`Field "${k}" cannot be edited`);
  }
  return patch;
}

/** Applies a patch and returns the names of fields that actually changed. */
export function applyEdit(d: Decision, patch: EditPatch): string[] {
  const changed: string[] = [];
  for (const [k, v] of Object.entries(patch) as [keyof EditPatch, never][]) {
    const same = JSON.stringify(d[k] ?? (typeof v === 'string' ? '' : undefined)) === JSON.stringify(v);
    if (same) continue;
    if ((k === 'decidedBy' || k === 'decidedOn') && v === '') delete d[k];
    else (d as unknown as Record<string, unknown>)[k] = v;
    changed.push(k);
  }
  return changed;
}

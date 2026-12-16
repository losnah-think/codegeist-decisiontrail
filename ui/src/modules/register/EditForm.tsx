import { useRef, useState, type FormEvent } from 'react';
import { api } from '../../api';
import { errorText } from '../../components';
import type { Alternative, Decision } from '../../types';

const MAX = { title: 120, statement: 400, rationale: 800, topic: 30, topics: 5, alternatives: 5, option: 80, whyNot: 300, decidedBy: 80 };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Errors = Partial<Record<'title' | 'statement' | 'rationale' | 'topics' | 'alternatives' | 'decidedBy' | 'decidedOn', string>>;

const parseTopics = (s: string) => [...new Set(s.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))];

function check(v: { title: string; statement: string; rationale: string; topics: string[]; alternatives: Alternative[]; decidedBy: string; decidedOn: string }): Errors {
  const e: Errors = {};
  const text = (k: 'title' | 'statement' | 'rationale') => {
    if (!v[k].trim()) e[k] = 'Enter a value.';
    else if (v[k].trim().length > MAX[k]) e[k] = `Use ${MAX[k]} characters or fewer.`;
  };
  text('title');
  text('statement');
  text('rationale');
  if (v.topics.length > MAX.topics) e.topics = `Use ${MAX.topics} topics or fewer.`;
  else if (v.topics.some((t) => t.length > MAX.topic)) e.topics = `Each topic can have ${MAX.topic} characters at most.`;
  if (v.alternatives.length > MAX.alternatives) e.alternatives = `Use ${MAX.alternatives} alternatives or fewer.`;
  else if (v.alternatives.some((a) => !a.option.trim() || a.option.trim().length > MAX.option || a.whyNot.trim().length > MAX.whyNot))
    e.alternatives = `Each option needs a name of ${MAX.option} characters or fewer, and a reason of ${MAX.whyNot} or fewer.`;
  if (v.decidedBy.trim().length > MAX.decidedBy) e.decidedBy = `Use ${MAX.decidedBy} characters or fewer.`;
  if (v.decidedOn && (!DATE.test(v.decidedOn) || Number.isNaN(Date.parse(v.decidedOn)))) e.decidedOn = 'Use the format YYYY-MM-DD.';
  return e;
}

interface Props {
  d: Decision;
  onSaved: (d: Decision) => void;
  onCancel: () => void;
}

export function EditForm({ d, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(d.title);
  const [statement, setStatement] = useState(d.statement);
  const [rationale, setRationale] = useState(d.rationale);
  const [topics, setTopics] = useState(d.topics.join(', '));
  const [alts, setAlts] = useState<Alternative[]>(d.alternatives.map((a) => ({ ...a })));
  const [decidedBy, setDecidedBy] = useState(d.decidedBy ?? '');
  const [decidedOn, setDecidedOn] = useState(d.decidedOn ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const form = useRef<HTMLFormElement>(null);

  const setAlt = (i: number, patch: Partial<Alternative>) => setAlts((cur) => cur.map((a, j) => (j === i ? { ...a, ...patch } : a)));

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const values = { title, statement, rationale, topics: parseTopics(topics), alternatives: alts.filter((a) => a.option.trim() || a.whyNot.trim()), decidedBy, decidedOn };
    const found = check(values);
    setErrors(found);
    setFailure(undefined);
    if (Object.keys(found).length) {
      queueMicrotask(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      onSaved(await api.invoke<Decision>('register.update', { id: d.id, fields: values }));
    } catch (e) {
      setFailure(errorText(e));
      setBusy(false);
    }
  };

  const field = (k: keyof Errors) => ({ 'aria-invalid': errors[k] ? (true as const) : undefined, 'aria-describedby': errors[k] ? `ef-${k}-err` : undefined });
  const err = (k: keyof Errors) =>
    errors[k] && (
      <p id={`ef-${k}-err`} className="rg-field__error">
        {errors[k]}
      </p>
    );

  return (
    <form ref={form} className="rg-form" aria-label={`Edit ${d.id}`} onSubmit={submit} noValidate>
      <div className="rg-field">
        <label className="dt-label" htmlFor="ef-title">Title</label>
        <input id="ef-title" className="dt-input" value={title} onChange={(e) => setTitle(e.target.value)} {...field('title')} />
        {err('title')}
      </div>
      <div className="rg-field">
        <label className="dt-label" htmlFor="ef-statement">Statement</label>
        <textarea id="ef-statement" className="dt-textarea" rows={3} value={statement} onChange={(e) => setStatement(e.target.value)} {...field('statement')} />
        {err('statement')}
      </div>
      <div className="rg-field">
        <label className="dt-label" htmlFor="ef-rationale">Why</label>
        <textarea id="ef-rationale" className="dt-textarea" rows={4} value={rationale} onChange={(e) => setRationale(e.target.value)} {...field('rationale')} />
        {err('rationale')}
      </div>
      <div className="rg-field">
        <label className="dt-label" htmlFor="ef-topics">Topics, separated by commas</label>
        <input id="ef-topics" className="dt-input" value={topics} onChange={(e) => setTopics(e.target.value)} {...field('topics')} />
        {err('topics')}
      </div>

      <fieldset className="rg-field rg-alts" aria-describedby={errors.alternatives ? 'ef-alternatives-err' : undefined}>
        <legend className="dt-label">Considered and set aside</legend>
        {alts.map((a, i) => (
          <div key={i} className="rg-alts__row">
            <div>
              <label className="dt-label" htmlFor={`ef-opt-${i}`}>Option {i + 1}</label>
              <input id={`ef-opt-${i}`} className="dt-input" value={a.option} onChange={(e) => setAlt(i, { option: e.target.value })} aria-invalid={errors.alternatives && !a.option.trim() ? true : undefined} />
            </div>
            <div>
              <label className="dt-label" htmlFor={`ef-why-${i}`}>Why not, option {i + 1}</label>
              <input id={`ef-why-${i}`} className="dt-input" value={a.whyNot} onChange={(e) => setAlt(i, { whyNot: e.target.value })} />
            </div>
            <button type="button" className="dt-btn dt-btn--ghost" aria-label={`Remove option ${i + 1}`} onClick={() => setAlts((cur) => cur.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        {alts.length < MAX.alternatives && (
          <button type="button" className="dt-btn dt-btn--secondary rg-alts__add" onClick={() => setAlts((cur) => [...cur, { option: '', whyNot: '' }])}>
            Add an alternative
          </button>
        )}
        {err('alternatives')}
      </fieldset>

      <div className="rg-form__pair">
        <div className="rg-field">
          <label className="dt-label" htmlFor="ef-by">Decided by</label>
          <input id="ef-by" className="dt-input" value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)} {...field('decidedBy')} />
          {err('decidedBy')}
        </div>
        <div className="rg-field">
          <label className="dt-label" htmlFor="ef-on">Decided on</label>
          <input id="ef-on" type="date" className="dt-input" value={decidedOn} onChange={(e) => setDecidedOn(e.target.value)} {...field('decidedOn')} />
          {err('decidedOn')}
        </div>
      </div>

      {failure && (
        <p className="rg-error" role="alert">
          {failure}
        </p>
      )}
      <div className="rg-actions">
        <button type="submit" className="dt-btn dt-btn--primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="dt-btn dt-btn--secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

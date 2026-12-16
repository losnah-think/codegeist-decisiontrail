import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, EvidencePin, Footprint, Loading, StatusChip, errorText, type Load } from '../../components';
import type { Candidate, Decision } from '../../types';
import './extract.css';

interface Found {
  pageId: string;
  pageTitle: string;
  blockCount: number;
  candidates: Candidate[];
}

export default function App(_props: { ctx: UiContext }) {
  const [load, setLoad] = useState<Load<Found>>({ state: 'loading' });

  const find = useCallback(() => {
    setLoad({ state: 'loading' });
    api.invoke<Found>('extract.findCandidates').then(
      (data) => setLoad({ state: 'ready', data }),
      (e) => setLoad({ state: 'error', message: errorText(e) }),
    );
  }, []);
  useEffect(find, [find]);

  return (
    <main className="dt-extract">
      <header className="dt-extract__head">
        <h1>Find decisions</h1>
        {load.state === 'ready' && load.data.candidates.length > 0 && (
          <p>
            {load.data.candidates.length} possible {load.data.candidates.length === 1 ? 'decision' : 'decisions'} on {load.data.pageTitle}. Check
            each one against its quote before saving.
          </p>
        )}
      </header>

      {load.state === 'loading' && <Loading label="Reading this page for decisions" />}
      {load.state === 'error' && <ErrorState message={load.message} onRetry={find} />}
      {load.state === 'ready' && load.data.candidates.length === 0 && (
        <Empty title="No decisions found on this page">
          <p>Items added with /decision are picked up first, so marking a settled choice that way helps.</p>
        </Empty>
      )}
      {load.state === 'ready' && load.data.candidates.length > 0 && (
        <ol className="dt-extract__list">
          {load.data.candidates.map((c, i) => (
            <li key={`${c.evidence.blockIndex}-${i}`}>
              <CandidateCard candidate={c} n={i + 1} />
            </li>
          ))}
        </ol>
      )}

      <footer className="dt-extract__foot">
        <button type="button" className="dt-btn dt-btn--secondary" onClick={() => api.close()}>
          Close
        </button>
      </footer>
    </main>
  );
}

type Phase = { kind: 'editing' } | { kind: 'saving' } | { kind: 'saved'; decision: Decision } | { kind: 'skipped' };

function CandidateCard({ candidate, n }: { candidate: Candidate; n: number }) {
  const id = useId();
  const [title, setTitle] = useState(candidate.title);
  const [statement, setStatement] = useState(candidate.statement);
  const [rationale, setRationale] = useState(candidate.rationale);
  const [replace, setReplace] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' });
  const [error, setError] = useState('');
  const summary = useRef<HTMLParagraphElement>(null);

  // Keyboard users keep their place when the card collapses under them.
  useEffect(() => {
    if (phase.kind === 'saved' || phase.kind === 'skipped') summary.current?.focus();
  }, [phase.kind]);

  const save = (status: 'Accepted' | 'Proposed') => {
    setPhase({ kind: 'saving' });
    setError('');
    const edited: Candidate = { ...candidate, title: title.trim(), statement: statement.trim(), rationale: rationale.trim() };
    const supersedes = replace ? candidate.possibleSupersedes?.id : undefined;
    api.invoke<Decision>('extract.confirm', { candidate: edited, status, ...(supersedes && { supersedes }) }).then(
      (decision) => setPhase({ kind: 'saved', decision }),
      (e) => {
        setError(errorText(e));
        setPhase({ kind: 'editing' });
      },
    );
  };

  if (phase.kind === 'saved') {
    const d = phase.decision;
    return (
      <article className="dt-card dt-extract__done">
        <Footprint className="dt-stamp dt-extract__stamp" />
        <p ref={summary} tabIndex={-1}>
          Saved as <strong>{d.id}</strong>: {d.title}
          {d.supersedes && <>, replacing {d.supersedes}</>}
        </p>
        <StatusChip status={d.status} />
      </article>
    );
  }

  if (phase.kind === 'skipped') {
    return (
      <article className="dt-card dt-extract__done dt-extract__done--skipped">
        <p ref={summary} tabIndex={-1}>
          Skipped: {candidate.title}
        </p>
        <button type="button" className="dt-btn dt-btn--ghost" onClick={() => setPhase({ kind: 'editing' })}>
          Undo skip
        </button>
      </article>
    );
  }

  const busy = phase.kind === 'saving';
  const incomplete = !title.trim() || !statement.trim();
  const sup = candidate.possibleSupersedes;
  const meta: [string, string | undefined][] = [
    ['Topics', candidate.topics.join(', ') || undefined],
    ['Decided by', candidate.decidedBy],
    ['Decided on', candidate.decidedOn],
  ];

  return (
    <article className="dt-card dt-extract__card" aria-labelledby={`${id}-h`} aria-busy={busy}>
      <h2 id={`${id}-h`} className="dt-extract__n">
        Possible decision {n}
      </h2>
      <EvidencePin evidence={candidate.evidence} />

      <div className="dt-extract__field">
        <label className="dt-label" htmlFor={`${id}-title`}>
          Title
        </label>
        <input id={`${id}-title`} className="dt-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="dt-extract__field">
        <label className="dt-label" htmlFor={`${id}-statement`}>
          Decision
        </label>
        <textarea
          id={`${id}-statement`}
          className="dt-textarea"
          rows={2}
          value={statement}
          maxLength={400}
          onChange={(e) => setStatement(e.target.value)}
        />
      </div>
      <div className="dt-extract__field">
        <label className="dt-label" htmlFor={`${id}-rationale`}>
          Why
        </label>
        <textarea
          id={`${id}-rationale`}
          className="dt-textarea"
          rows={3}
          value={rationale}
          maxLength={800}
          onChange={(e) => setRationale(e.target.value)}
        />
      </div>

      {candidate.alternatives.length > 0 && (
        <section className="dt-extract__field" aria-labelledby={`${id}-alt`}>
          <h3 id={`${id}-alt`} className="dt-label">
            Considered and set aside
          </h3>
          <ul className="dt-extract__alts">
            {candidate.alternatives.map((a) => (
              <li key={a.option}>
                <strong>{a.option}</strong>
                {a.whyNot && <>: {a.whyNot}</>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="dt-extract__meta">
        {meta
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt className="dt-label">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>

      {sup && (
        <div className="dt-extract__replace">
          <input id={`${id}-replace`} type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          <label htmlFor={`${id}-replace`}>
            <strong>Replace {sup.id}</strong>
            <span>{sup.reason}</span>
          </label>
        </div>
      )}

      {error && (
        <p className="dt-extract__error" role="alert">
          {error}
        </p>
      )}
      {incomplete && <p className="dt-extract__hint">Add a title and a decision to save.</p>}
      {replace && <p className="dt-extract__hint">Only an accepted decision can replace {sup?.id}.</p>}

      <div className="dt-extract__actions">
        <button type="button" className="dt-btn dt-btn--primary" disabled={busy || incomplete} onClick={() => save('Accepted')}>
          {busy ? 'Saving' : 'Save as accepted'}
        </button>
        <button type="button" className="dt-btn dt-btn--secondary" disabled={busy || incomplete || replace} onClick={() => save('Proposed')}>
          Save as proposed
        </button>
        <button type="button" className="dt-btn dt-btn--ghost" disabled={busy} onClick={() => setPhase({ kind: 'skipped' })}>
          Skip
        </button>
      </div>
    </article>
  );
}

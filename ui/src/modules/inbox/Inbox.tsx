import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api, pageUrl } from '../../api';
import { Empty, ErrorState, EvidencePin, Footprint, Loading, StatusChip, errorText, type Load } from '../../components';
import type { Candidate, Decision, InboxEntry } from '../../types';
import './inbox.css';

const DAY = 86_400_000;

function foundWhen(iso: string): string {
  const day = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY);
  const then = new Date(iso);
  const diff = day(new Date()) - day(then);
  if (diff <= 0) return 'today';
  if (diff === 1) return 'yesterday';
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** Lists auto-detected candidates and calls onChanged after an accept or dismiss so the register can reload. */
export default function Inbox({ onChanged }: { onChanged?: () => void }) {
  const [load, setLoad] = useState<Load<InboxEntry[]>>({ state: 'loading' });
  const [handled, setHandled] = useState(0);

  const fetchList = useCallback(() => {
    setHandled(0);
    setLoad({ state: 'loading' });
    api.invoke<InboxEntry[]>('inbox.list').then(
      (data) => setLoad({ state: 'ready', data }),
      (e) => setLoad({ state: 'error', message: errorText(e) }),
    );
  }, []);
  useEffect(fetchList, [fetchList]);

  if (load.state === 'loading') return <Loading label="Checking the inbox" />;
  if (load.state === 'error') return <ErrorState message={load.message} onRetry={fetchList} />;
  if (!load.data.length)
    return (
      <Empty title="Nothing waiting">
        <p>Pages in watched spaces are scanned when they are published. An admin picks the spaces in DecisionTrail settings.</p>
      </Empty>
    );

  const total = load.data.reduce((n, e) => n + e.candidates.length, 0);
  const changed = () => {
    setHandled((n) => n + 1);
    onChanged?.();
  };

  return (
    <div className="dt-inbox">
      {load.data.map((entry) => (
        <PageGroup key={entry.pageId} entry={entry} onChanged={changed} />
      ))}
      {handled >= total && (
        <p className="dt-inbox__clear" role="status">
          <Footprint />
          Inbox is clear. New findings appear here when a watched page is published.
        </p>
      )}
    </div>
  );
}

function PageGroup({ entry, onChanged }: { entry: InboxEntry; onChanged?: () => void }) {
  const id = useId();
  return (
    <section className="dt-inbox__page" aria-labelledby={id}>
      <header className="dt-inbox__page-head">
        <h2 id={id}>
          <button type="button" className="dt-inbox__page-link" onClick={() => api.navigate(pageUrl(entry.pageId))}>
            {entry.pageTitle || 'Untitled page'}
          </button>
        </h2>
        <p>
          Found <time dateTime={entry.detectedAt}>{foundWhen(entry.detectedAt)}</time>
        </p>
      </header>
      <ol className="dt-inbox__list">
        {entry.candidates.map((c) => (
          <li key={c.evidence.quote}>
            <CandidateCard pageId={entry.pageId} candidate={c} onChanged={onChanged} />
          </li>
        ))}
      </ol>
    </section>
  );
}

type Phase = { kind: 'open' } | { kind: 'busy' } | { kind: 'saved'; decision: Decision } | { kind: 'dismissed' };

function CandidateCard({ pageId, candidate, onChanged }: { pageId: string; candidate: Candidate; onChanged?: () => void }) {
  const id = useId();
  const [title, setTitle] = useState(candidate.title);
  const [statement, setStatement] = useState(candidate.statement);
  const [rationale, setRationale] = useState(candidate.rationale);
  const [phase, setPhase] = useState<Phase>({ kind: 'open' });
  const [error, setError] = useState('');
  const summary = useRef<HTMLParagraphElement>(null);

  // Keyboard users keep their place when the card collapses under them.
  useEffect(() => {
    if (phase.kind === 'saved' || phase.kind === 'dismissed') summary.current?.focus();
  }, [phase.kind]);

  const run = <T,>(name: string, payload: Record<string, unknown>, done: (r: T) => Phase) => {
    setPhase({ kind: 'busy' });
    setError('');
    api.invoke<T>(name, { pageId, quote: candidate.evidence.quote, ...payload }).then(
      (r) => {
        setPhase(done(r));
        onChanged?.();
      },
      (e) => {
        setError(errorText(e));
        setPhase({ kind: 'open' });
      },
    );
  };
  const save = (status: 'Accepted' | 'Proposed') =>
    run<Decision>(
      'inbox.accept',
      { status, candidate: { title: title.trim(), statement: statement.trim(), rationale: rationale.trim() } },
      (decision) => ({ kind: 'saved', decision }),
    );

  if (phase.kind === 'saved') {
    const d = phase.decision;
    return (
      <article className="dt-card dt-inbox__done">
        <Footprint className="dt-stamp dt-inbox__stamp" />
        <p ref={summary} tabIndex={-1}>
          Saved as <strong>{d.id}</strong>: {d.title}
        </p>
        <StatusChip status={d.status} />
      </article>
    );
  }
  if (phase.kind === 'dismissed') {
    return (
      <article className="dt-card dt-inbox__done dt-inbox__done--dismissed">
        <p ref={summary} tabIndex={-1}>
          Dismissed: {candidate.title}
        </p>
      </article>
    );
  }

  const busy = phase.kind === 'busy';
  const incomplete = !title.trim() || !statement.trim();
  const meta: [string, string | undefined][] = [
    ['Topics', candidate.topics.join(', ') || undefined],
    ['Decided by', candidate.decidedBy],
    ['Decided on', candidate.decidedOn],
  ];

  return (
    <article className="dt-card dt-inbox__card" aria-labelledby={`${id}-h`} aria-busy={busy}>
      <EvidencePin evidence={candidate.evidence} />
      <h3 id={`${id}-h`}>{title.trim() || candidate.title}</h3>
      <p>{statement.trim() || candidate.statement}</p>
      {(rationale.trim() || candidate.rationale) && (
        <p className="dt-inbox__why">
          <span className="dt-label">Why</span>
          {rationale.trim() || candidate.rationale}
        </p>
      )}

      {candidate.alternatives.length > 0 && (
        <section aria-labelledby={`${id}-alt`}>
          <h4 id={`${id}-alt`} className="dt-label">
            Considered and set aside
          </h4>
          <ul className="dt-inbox__alts">
            {candidate.alternatives.map((a) => (
              <li key={a.option}>
                <strong>{a.option}</strong>
                {a.whyNot && <>: {a.whyNot}</>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="dt-inbox__meta">
        {meta
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt className="dt-label">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>

      <details className="dt-inbox__edit">
        <summary>Edit before saving</summary>
        <div className="dt-inbox__fields">
          <div>
            <label className="dt-label" htmlFor={`${id}-title`}>
              Title
            </label>
            <input id={`${id}-title`} className="dt-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="dt-label" htmlFor={`${id}-statement`}>
              Decision
            </label>
            <textarea id={`${id}-statement`} className="dt-textarea" rows={2} value={statement} maxLength={400} onChange={(e) => setStatement(e.target.value)} />
          </div>
          <div>
            <label className="dt-label" htmlFor={`${id}-rationale`}>
              Why
            </label>
            <textarea id={`${id}-rationale`} className="dt-textarea" rows={3} value={rationale} maxLength={800} onChange={(e) => setRationale(e.target.value)} />
          </div>
        </div>
      </details>

      {error && (
        <p className="dt-inbox__error" role="alert">
          {error}
        </p>
      )}
      {incomplete && <p className="dt-inbox__hint">Add a title and a decision to save.</p>}

      <div className="dt-inbox__actions">
        <button type="button" className="dt-btn dt-btn--primary" disabled={busy || incomplete} onClick={() => save('Accepted')}>
          {busy ? 'Saving' : 'Accept'}
        </button>
        <button type="button" className="dt-btn dt-btn--secondary" disabled={busy || incomplete} onClick={() => save('Proposed')}>
          Save as proposed
        </button>
        <button type="button" className="dt-btn dt-btn--ghost" disabled={busy} onClick={() => run('inbox.dismiss', {}, () => ({ kind: 'dismissed' }))}>
          Dismiss
        </button>
      </div>
    </article>
  );
}

/** Number of candidates waiting, for the tab label. */
export async function inboxCount(): Promise<number> {
  try {
    const n = await api.invoke<number>('inbox.count');
    return typeof n === 'number' ? n : 0;
  } catch {
    // A badge is not worth an error state; the Inbox tab itself shows one.
    return 0;
  }
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, EvidencePin, Footprint, Loading, StatusChip, errorText, type Load } from '../../components';
import type { Decision, DecisionStatus } from '../../types';
import './register.css';

type Filter = 'All' | DecisionStatus;
const FILTERS: Filter[] = ['All', 'Accepted', 'Proposed', 'Superseded', 'Rejected'];
const ACTIONS: Partial<Record<DecisionStatus, { label: string; to: DecisionStatus; primary?: boolean }[]>> = {
  Proposed: [{ label: 'Accept', to: 'Accepted', primary: true }, { label: 'Reject', to: 'Rejected' }],
  Accepted: [{ label: 'Reject', to: 'Rejected' }],
  Rejected: [{ label: 'Reopen', to: 'Proposed' }],
};

const newestFirst = (a: Decision, b: Decision) => (b.decidedOn ?? '').localeCompare(a.decidedOn ?? '') || b.id.localeCompare(a.id);
const haystack = (d: Decision) => [d.title, d.statement, d.rationale, ...d.topics].join(' ').toLowerCase();
const day = (iso: string) => iso.slice(0, 10);

export default function App(_props: { ctx: UiContext }) {
  const [load, setLoad] = useState<Load<Decision[]>>({ state: 'loading' });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [selectedId, setSelectedId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  const reload = useCallback(() => {
    setLoad({ state: 'loading' });
    api
      .invoke<Decision[]>('register.list')
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((e) => setLoad({ state: 'error', message: errorText(e) }));
  }, []);
  useEffect(reload, [reload]);

  const all = useMemo(() => (load.state === 'ready' ? [...load.data].sort(newestFirst) : []), [load]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { All: all.length, Accepted: 0, Proposed: 0, Superseded: 0, Rejected: 0 };
    all.forEach((d) => c[d.status]++);
    return c;
  }, [all]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((d) => (filter === 'All' || d.status === filter) && (!q || haystack(d).includes(q)));
  }, [all, query, filter]);
  const selected = shown.find((d) => d.id === selectedId) ?? shown[0];

  const select = (id: string) => {
    setSelectedId(id);
    setActionError(undefined);
  };
  const clearFilters = () => {
    setQuery('');
    setFilter('All');
  };
  const jumpTo = (id: string) => {
    clearFilters();
    select(id);
  };

  const move = async (d: Decision, to: DecisionStatus) => {
    setBusy(true);
    setActionError(undefined);
    try {
      const updated = await api.invoke<Decision>('register.setStatus', { id: d.id, status: to });
      setLoad((cur) => (cur.state === 'ready' ? { state: 'ready', data: cur.data.map((x) => (x.id === updated.id ? updated : x)) } : cur));
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="rg">
      <header className="rg-head">
        <span className="rg-mark">
          <Footprint />
          <h1>DecisionTrail</h1>
        </span>
        <p className="rg-tagline">Every decision your team made, pinned to the paragraph it came from.</p>
      </header>

      {load.state === 'loading' && <Loading label="Following the trail" />}
      {load.state === 'error' && <ErrorState message={load.message} onRetry={reload} />}
      {load.state === 'ready' && all.length === 0 && (
        <Empty title="No footprints yet">
          <p>To start, open a meeting notes page in Confluence, choose the ••• menu, then choose Find decisions.</p>
        </Empty>
      )}
      {load.state === 'ready' && all.length > 0 && (
        <>
          <div className="rg-bar">
            <div className="rg-search">
              <label className="dt-label" htmlFor="rg-search">
                Search decisions
              </label>
              <input id="rg-search" type="search" className="dt-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, statement, reason or topic" />
            </div>
            <div className="rg-filters" role="group" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button key={f} type="button" className="rg-filter" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f} ({counts[f]})
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <Empty title="No decisions match">
              <p>Try a different word or another status.</p>
              <button type="button" className="dt-btn dt-btn--secondary" onClick={clearFilters}>
                Clear filters
              </button>
            </Empty>
          ) : (
            <div className="rg-panes">
              <nav aria-label="Decision trail">
                <ol className="rg-trail">
                  {shown.map((d) => (
                    <li key={d.id} className="rg-step" data-status={d.status}>
                      <Footprint className="rg-step__foot" />
                      <button type="button" className="rg-item" aria-current={d.id === selected?.id} onClick={() => select(d.id)}>
                        <span className="rg-item__top">
                          <span className="rg-id">{d.id}</span>
                          <StatusChip status={d.status} />
                        </span>
                        <span className="rg-item__title">{d.title}</span>
                        <span className="rg-item__meta">
                          {d.decidedOn && <span>Decided {d.decidedOn}</span>}
                          {d.topics.length > 0 && <span>{d.topics.join(', ')}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
              {selected && <Detail d={selected} busy={busy} error={actionError} onMove={move} onJump={jumpTo} />}
            </div>
          )}
        </>
      )}
    </main>
  );
}

interface DetailProps {
  d: Decision;
  busy: boolean;
  error?: string;
  onMove: (d: Decision, to: DecisionStatus) => void;
  onJump: (id: string) => void;
}

function Detail({ d, busy, error, onMove, onJump }: DetailProps) {
  return (
    <article className="rg-detail" aria-label={`${d.id} ${d.title}`}>
      <div className="rg-detail__head">
        <span className="rg-id">{d.id}</span>
        <div className="rg-detail__title">
          <h2>{d.title}</h2>
          <StatusChip status={d.status} />
        </div>
        <p className="rg-statement">{d.statement}</p>
      </div>

      <EvidencePin evidence={d.evidence} />

      <div className="rg-actions">
        {ACTIONS[d.status]?.map((a) => (
          <button key={a.to} type="button" className={`dt-btn ${a.primary ? 'dt-btn--primary' : 'dt-btn--secondary'}`} disabled={busy} onClick={() => onMove(d, a.to)}>
            {busy ? 'Saving…' : a.label}
          </button>
        ))}
        <button type="button" className="dt-btn dt-btn--ghost" onClick={() => api.openTrailGuide(`Why did we decide ${d.id}?`)}>
          Ask Trail Guide
        </button>
      </div>
      {error && (
        <p className="rg-error" role="alert">
          {error}
        </p>
      )}

      <section className="rg-section">
        <h3>Why</h3>
        <p>{d.rationale}</p>
      </section>

      {d.alternatives.length > 0 && (
        <section className="rg-section">
          <h3>Considered and set aside</h3>
          <ul className="rg-list">
            {d.alternatives.map((a) => (
              <li key={a.option} className="rg-alt">
                <strong>{a.option}</strong>: {a.whyNot}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(d.supersedes || d.supersededBy) && (
        <section className="rg-section">
          <h3>Supersede chain</h3>
          <div className="rg-chain">
            {d.supersedes && (
              <button type="button" className="dt-btn dt-btn--secondary" onClick={() => onJump(d.supersedes!)}>
                Replaces {d.supersedes}
              </button>
            )}
            {d.supersededBy && (
              <button type="button" className="dt-btn dt-btn--secondary" onClick={() => onJump(d.supersededBy!)}>
                Replaced by {d.supersededBy}
              </button>
            )}
          </div>
        </section>
      )}

      {d.links.length > 0 && (
        <section className="rg-section">
          <h3>Linked Jira work items</h3>
          <ul className="rg-list">
            {d.links.map((l) => (
              <li key={l.issueKey}>
                <strong>{l.issueKey}</strong>: {l.outcome}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rg-section">
        <h3>History</h3>
        <ul className="rg-list rg-history">
          {d.history.map((h, i) => (
            <li key={i}>
              <time dateTime={h.at}>{day(h.at)}</time>
              <span>
                {h.action === 'created' && `Created${h.to ? ` as ${h.to}` : ''}`}
                {h.action === 'status' && `${h.from} to ${h.to}`}
                {h.action === 'superseded' && (h.to ? `${h.from} to ${h.to}` : 'Superseded another decision')}
                {h.action === 'edited' && 'Edited'}
                {h.note && `: ${h.note}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

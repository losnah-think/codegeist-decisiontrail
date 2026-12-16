import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, EvidencePin, Footprint, Loading, StatusChip, errorText, type Load } from '../../components';
import type { Decision, DecisionStatus } from '../../types';
import Inbox, { inboxCount } from '../inbox/Inbox';
import { EditForm } from './EditForm';
import { ReplaceDialog } from './ReplaceDialog';
import './register.css';

type Filter = 'All' | DecisionStatus;
const FILTERS: Filter[] = ['All', 'Accepted', 'Proposed', 'Superseded', 'Rejected'];
const ACTIONS: Partial<Record<DecisionStatus, { label: string; to: DecisionStatus; primary?: boolean }[]>> = {
  Proposed: [{ label: 'Accept', to: 'Accepted', primary: true }, { label: 'Reject', to: 'Rejected' }],
  Accepted: [{ label: 'Reject', to: 'Rejected' }],
  Rejected: [{ label: 'Reopen', to: 'Proposed' }],
};

const SORTS = {
  decided: { label: 'Newest decision', cmp: (a: Decision, b: Decision) => (b.decidedOn ?? '').localeCompare(a.decidedOn ?? '') || b.id.localeCompare(a.id) },
  updated: { label: 'Recently updated', cmp: (a: Decision, b: Decision) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id) },
  id: { label: 'Decision id', cmp: (a: Decision, b: Decision) => a.id.localeCompare(b.id) },
};
type Sort = keyof typeof SORTS;
const TOPIC_CHIPS = 8;
const READ_ONLY: Partial<Record<DecisionStatus, string>> = {
  Superseded: 'Superseded decisions are read-only. Open the decision that replaced it to make changes.',
  Rejected: 'Rejected decisions are read-only. Reopen this decision to edit it.',
};
const haystack = (d: Decision) => [d.title, d.statement, d.rationale, ...d.topics].join(' ').toLowerCase();
const day = (iso: string) => iso.slice(0, 10);

type Tab = 'decisions' | 'inbox';

export default function App(_props: { ctx: UiContext }) {
  const [tab, setTab] = useState<Tab>('decisions');
  const [pending, setPending] = useState(0);
  const [load, setLoad] = useState<Load<Decision[]>>({ state: 'loading' });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [topic, setTopic] = useState<string>();
  const [sort, setSort] = useState<Sort>('decided');
  const [selectedId, setSelectedId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  const reload = useCallback(() => {
    setLoad({ state: 'loading' });
    api
      .invoke<Decision[]>('register.list')
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((e) => setLoad({ state: 'error', message: errorText(e) }));
    inboxCount().then(setPending, () => setPending(0));
  }, []);
  useEffect(reload, [reload]);

  const all = useMemo(() => (load.state === 'ready' ? [...load.data].sort(SORTS[sort].cmp) : []), [load, sort]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { All: all.length, Accepted: 0, Proposed: 0, Superseded: 0, Rejected: 0 };
    all.forEach((d) => c[d.status]++);
    return c;
  }, [all]);
  const topics = useMemo(() => {
    const n = new Map<string, number>();
    all.forEach((d) => d.topics.forEach((t) => n.set(t, (n.get(t) ?? 0) + 1)));
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, TOPIC_CHIPS);
  }, [all]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((d) => (filter === 'All' || d.status === filter) && (!topic || d.topics.includes(topic)) && (!q || haystack(d).includes(q)));
  }, [all, query, filter, topic]);
  const selected = shown.find((d) => d.id === selectedId) ?? shown[0];

  const select = (id: string) => {
    setSelectedId(id);
    setActionError(undefined);
  };
  // One column on narrow screens: the detail sits below the list, so bring it into view and move focus there.
  const pick = (id: string) => {
    select(id);
    if (!window.matchMedia('(max-width: 760px)').matches) return;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('.rg-detail');
      el?.scrollIntoView({ block: 'start' });
      el?.focus({ preventScroll: true });
    });
  };
  const clearFilters = () => {
    setQuery('');
    setFilter('All');
    setTopic(undefined);
  };
  const jumpTo = (id: string) => {
    clearFilters();
    select(id);
  };
  const replaceIn = (...updated: Decision[]) =>
    setLoad((cur) => (cur.state === 'ready' ? { state: 'ready', data: cur.data.map((x) => updated.find((u) => u.id === x.id) ?? x) } : cur));

  const move = async (d: Decision, to: DecisionStatus) => {
    setBusy(true);
    setActionError(undefined);
    try {
      replaceIn(await api.invoke<Decision>('register.setStatus', { id: d.id, status: to }));
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const replaced = ({ old, next }: { old: Decision; next: Decision }) => {
    replaceIn(old, next);
    jumpTo(next.id);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'decisions', label: 'Decisions' },
    { key: 'inbox', label: pending > 0 ? `Inbox (${pending})` : 'Inbox' },
  ];
  const onTabKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === tab);
    const to = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setTab(tabs[to].key);
    document.getElementById(`rg-tab-${tabs[to].key}`)?.focus();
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

      <div className="rg-tabs" role="tablist" aria-label="DecisionTrail sections" onKeyDown={onTabKey}>
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" id={`rg-tab-${t.key}`} className="rg-tab" aria-selected={tab === t.key} aria-controls={`rg-panel-${t.key}`} tabIndex={tab === t.key ? 0 : -1} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="rg-panel-decisions" aria-labelledby="rg-tab-decisions" hidden={tab !== 'decisions'}>
        {load.state === 'loading' && <Loading label="Following the trail" />}
        {load.state === 'error' && <ErrorState message={load.message} onRetry={reload} />}
        {load.state === 'ready' && all.length === 0 && (
          <Empty title="No footprints yet">
            <ol className="rg-steps">
              <li>Pick spaces to watch in Confluence settings &gt; DecisionTrail settings, or open a page and choose ••• &gt; Apps &gt; Find decisions.</li>
              <li>Review what DecisionTrail found in the Inbox tab.</li>
              <li>Jira warns when new work clashes with an accepted decision.</li>
            </ol>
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
              <div className="rg-sort">
                <label className="dt-label" htmlFor="rg-sort">
                  Sort by
                </label>
                <select id="rg-sort" className="dt-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  {Object.entries(SORTS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="rg-filters" role="group" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button key={f} type="button" className="rg-filter" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f} ({counts[f]})
                </button>
              ))}
            </div>
            {topics.length > 0 && (
              <div className="rg-filters" role="group" aria-label="Filter by topic">
                {topics.map(([t, n]) => (
                  <button key={t} type="button" className="rg-filter rg-filter--topic" aria-pressed={topic === t} aria-label={`Topic ${t}, ${n}`} onClick={() => setTopic(topic === t ? undefined : t)}>
                    {t}
                  </button>
                ))}
              </div>
            )}

            {shown.length === 0 ? (
              <Empty title="No decisions match">
                <p>Try a different word, status or topic.</p>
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
                        <button type="button" className="rg-item" aria-current={d.id === selected?.id} onClick={() => pick(d.id)}>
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
                {selected && (
                  <Detail key={selected.id} d={selected} accepted={all.filter((x) => x.status === 'Accepted' && x.id !== selected.id)} busy={busy} error={actionError} onMove={move} onJump={jumpTo} onSaved={replaceIn} onReplaced={replaced} />
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div role="tabpanel" id="rg-panel-inbox" aria-labelledby="rg-tab-inbox" hidden={tab !== 'inbox'}>
        {tab === 'inbox' && <Inbox onChanged={reload} />}
      </div>
    </main>
  );
}

interface DetailProps {
  d: Decision;
  /** Other Accepted decisions that could replace this one. */
  accepted: Decision[];
  busy: boolean;
  error?: string;
  onMove: (d: Decision, to: DecisionStatus) => void;
  onJump: (id: string) => void;
  onSaved: (d: Decision) => void;
  onReplaced: (r: { old: Decision; next: Decision }) => void;
}

function Detail({ d, accepted, busy, error, onMove, onJump, onSaved, onReplaced }: DetailProps) {
  const [editing, setEditing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const editable = d.status === 'Proposed' || d.status === 'Accepted';
  const editBtn = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) editBtn.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <article className="rg-detail" tabIndex={-1} aria-label={`${d.id} ${d.title}`}>
      <div className="rg-detail__head">
        <span className="rg-id">{d.id}</span>
        <div className="rg-detail__title">
          <h2>{d.title}</h2>
          <StatusChip status={d.status} />
        </div>
        {(d.decidedOn || d.decidedBy) && (
          <p className="rg-muted">
            {d.decidedOn && `Decided ${d.decidedOn}`}
            {d.decidedOn && d.decidedBy && ' by '}
            {!d.decidedOn && d.decidedBy && 'Decided by '}
            {d.decidedBy}
          </p>
        )}
        {!editing && <p className="rg-statement">{d.statement}</p>}
      </div>

      <EvidencePin evidence={d.evidence} />

      {editing ? (
        <EditForm
          d={d}
          onSaved={(u) => {
            onSaved(u);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <div className="rg-actions">
            {ACTIONS[d.status]?.map((a) => (
              <button key={a.to} type="button" className={`dt-btn ${a.primary ? 'dt-btn--primary' : 'dt-btn--secondary'}`} disabled={busy} onClick={() => onMove(d, a.to)}>
                {busy ? 'Saving…' : a.label}
              </button>
            ))}
            {editable && (
              <button ref={editBtn} type="button" className="dt-btn dt-btn--secondary" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            {d.status === 'Accepted' && (
              <button type="button" className="dt-btn dt-btn--secondary" onClick={() => setReplacing(true)}>
                Replace with…
              </button>
            )}
            <button type="button" className="dt-btn dt-btn--ghost" onClick={() => api.openTrailGuide(`Why did we decide ${d.id}?`)}>
              Ask Trail Guide
            </button>
          </div>
          {READ_ONLY[d.status] && <p className="rg-muted">{READ_ONLY[d.status]}</p>}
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
                    <strong>{a.option}</strong>
                    {a.whyNot && `: ${a.whyNot}`}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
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
              <li key={l.issueKey} className="rg-link">
                <button type="button" className="rg-issue" onClick={() => api.navigate(`/browse/${encodeURIComponent(l.issueKey)}`)}>
                  {l.issueKey}
                </button>
                <span>{l.outcome}</span>
                <time dateTime={l.at}>{day(l.at)}</time>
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

      {replacing && (
        <ReplaceDialog
          old={d}
          candidates={accepted}
          onClose={() => setReplacing(false)}
          onDone={(r) => {
            setReplacing(false);
            onReplaced(r);
          }}
        />
      )}
    </article>
  );
}

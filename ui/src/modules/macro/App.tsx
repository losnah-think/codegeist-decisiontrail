import { useCallback, useEffect, useState } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, EvidencePin, Loading, StatusChip, errorText, type Load } from '../../components';
import type { Decision, DecisionStatus } from '../../types';
import './macro.css';

type CardDecision = Omit<Decision, 'links' | 'history'> & { replacedBy?: { id: string; title: string; status: DecisionStatus } };
type Hit = Pick<Decision, 'id' | 'title' | 'status' | 'statement'>;

const UNAVAILABLE = 'This decision is not available';

function Picker({ initial }: { initial?: string }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Load<Hit[]>>({ state: 'loading' });
  const [selected, setSelected] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    setHits({ state: 'loading' });
    api.invoke<Hit[]>('macro.search', { query }).then(
      (data) => alive && setHits({ state: 'ready', data }),
      (e) => alive && setHits({ state: 'error', message: errorText(e) }),
    );
    return () => void (alive = false);
  }, [query, tries]);

  const insert = async () => {
    if (!selected) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      await api.submitConfig({ decisionId: selected });
    } catch (e) {
      setSaveError(errorText(e));
      setSaving(false);
    }
  };

  return (
    <section className="mc" aria-labelledby="mc-title">
      <h1 id="mc-title">Choose a decision</h1>
      <div>
        <label className="dt-label" htmlFor="mc-q">
          Search decisions
        </label>
        <input id="mc-q" className="dt-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ID, title or topic" autoComplete="off" />
      </div>
      {hits.state === 'loading' && <Loading label="Searching decisions" />}
      {hits.state === 'error' && <ErrorState message={hits.message} onRetry={() => setTries((n) => n + 1)} />}
      {hits.state === 'ready' && !hits.data.length && <Empty title="No matching decisions">{query ? <p>Try another word.</p> : <p>Accepted and proposed decisions appear here.</p>}</Empty>}
      {hits.state === 'ready' && hits.data.length > 0 && (
        <ul className="mc-list" aria-label="Decisions">
          {hits.data.map((h) => (
            <li key={h.id}>
              <button type="button" className="mc-item" aria-pressed={selected === h.id} onClick={() => setSelected(h.id)}>
                <span className="mc-item__tick" aria-hidden="true">
                  {selected === h.id ? '✓' : ''}
                </span>
                <span className="mc-item__id">{h.id}</span>
                <span className="mc-item__title">{h.title}</span>
                <StatusChip status={h.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && <p className="mc-selected">Selected: {selected}</p>}
      {saveError && (
        <p className="mc-error" role="alert">
          {saveError}
        </p>
      )}
      <div className="mc-actions">
        <button type="button" className="dt-btn dt-btn--secondary" onClick={() => api.close()}>
          Cancel
        </button>
        <button type="button" className="dt-btn dt-btn--primary" disabled={!selected || saving} onClick={insert}>
          Insert card
        </button>
      </div>
    </section>
  );
}

function Notice({ d }: { d: CardDecision }) {
  if (d.status === 'Superseded')
    return (
      <p className="mc-notice mc-notice--Superseded">
        {d.replacedBy ? `Replaced by ${d.replacedBy.id}: ${d.replacedBy.title}` : 'This decision was replaced'}
      </p>
    );
  if (d.status === 'Rejected') return <p className="mc-notice mc-notice--Rejected">This decision was rejected</p>;
  return null;
}

function Card({ decisionId }: { decisionId: string }) {
  const [load, setLoad] = useState<Load<CardDecision>>({ state: 'loading' });
  const [missing, setMissing] = useState(false);

  const fetchIt = useCallback(() => {
    setLoad({ state: 'loading' });
    setMissing(false);
    api.invoke<CardDecision>('macro.get', { decisionId }).then(
      (data) => setLoad({ state: 'ready', data }),
      (e) => {
        const message = errorText(e);
        // Hidden and missing decisions share one answer so the card never confirms a decision exists.
        if (message.includes('Decision not found')) setMissing(true);
        setLoad({ state: 'error', message });
      },
    );
  }, [decisionId]);

  useEffect(fetchIt, [fetchIt]);

  if (load.state === 'loading') return <Loading label="Loading decision" />;
  if (missing) return <Empty title={UNAVAILABLE} />;
  if (load.state === 'error') return <ErrorState message={load.message} onRetry={fetchIt} />;
  const d = load.data;
  return (
    <article className="dt-card mc-card" aria-labelledby="mc-card-title">
      <div className="mc-card__top">
        <span className="mc-card__id">{d.id}</span>
        <StatusChip status={d.status} />
      </div>
      <Notice d={d} />
      <h2 id="mc-card-title">{d.title}</h2>
      <p className="mc-card__statement">{d.statement}</p>
      <EvidencePin evidence={d.evidence} />
      {d.rationale && (
        <details className="mc-why">
          <summary>Why</summary>
          <p>{d.rationale}</p>
        </details>
      )}
    </article>
  );
}

export default function App({ ctx }: { ctx: UiContext }) {
  const config = ctx.extension.config as { decisionId?: string } | undefined;
  if (ctx.extension.macro?.isConfiguring) return <Picker initial={config?.decisionId} />;
  if (!config?.decisionId)
    return (
      <Empty title="Choose a decision to show">
        <p>Edit the macro to pick one</p>
      </Empty>
    );
  return <Card decisionId={config.decisionId} />;
}

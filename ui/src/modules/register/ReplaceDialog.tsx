import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../../api';
import { errorText } from '../../components';
import type { Decision } from '../../types';

interface Props {
  old: Decision;
  candidates: Decision[];
  onClose: () => void;
  /** Called with the replacing decision after the resolver succeeds. */
  onDone: (result: { old: Decision; next: Decision }) => void;
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), [href], select, textarea, [tabindex]:not([tabindex="-1"])';

export function ReplaceDialog({ old, candidates, onClose, onDone }: Props) {
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    search.current?.focus();
    return () => opener?.focus();
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter((c) => !q || `${c.id} ${c.title} ${c.topics.join(' ')}`.toLowerCase().includes(q));
  }, [candidates, query]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!busy) onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const confirm = async () => {
    if (!pick) return;
    setBusy(true);
    setError(undefined);
    try {
      onDone(await api.invoke<{ old: Decision; next: Decision }>('register.supersede', { id: old.id, byId: pick }));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="rg-scrim" onKeyDown={onKey}>
      <div ref={box} className="rg-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-title">
        <h2 id="rd-title">Replace {old.id}</h2>
        <p className="rg-muted">Pick the accepted decision that takes its place.</p>
        <div>
          <label className="dt-label" htmlFor="rd-search">Search accepted decisions</label>
          <input ref={search} id="rd-search" type="search" className="dt-input" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {candidates.length === 0 ? (
          <p className="rg-muted">There is no other Accepted decision to pick.</p>
        ) : shown.length === 0 ? (
          <p className="rg-muted">No accepted decision matches.</p>
        ) : (
          <fieldset className="rg-pick">
            <legend className="dt-visually-hidden">Accepted decisions</legend>
            {shown.map((c) => (
              <label key={c.id} className="rg-pick__row">
                <input type="radio" name="replacement" value={c.id} checked={pick === c.id} onChange={() => setPick(c.id)} />
                <span>
                  <span className="rg-id">{c.id}</span> {c.title}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {pick && (
          <p className="rg-confirm" role="status">
            {old.id} will be marked Superseded and replaced by {pick}
          </p>
        )}
        {error && (
          <p className="rg-error" role="alert">
            {error}
          </p>
        )}
        <div className="rg-actions">
          <button type="button" className="dt-btn dt-btn--primary" disabled={!pick || busy} onClick={confirm}>
            {busy ? 'Saving…' : 'Replace decision'}
          </button>
          <button type="button" className="dt-btn dt-btn--secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

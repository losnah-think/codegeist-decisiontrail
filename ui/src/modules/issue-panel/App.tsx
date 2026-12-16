import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, EvidencePin, Footprint, Loading, errorText, type Load } from '../../components';
import type { ConflictFinding, ConflictReport, Decision, IssueLink } from '../../types';
import './issue-panel.css';

type Outcome = IssueLink['outcome'];
interface Answer {
  outcome: Outcome;
  at: string;
  note?: string;
}

type Panel =
  | { disabled: true; projectKey: string }
  | {
      disabled?: false;
      report: ConflictReport;
      threshold: number;
      checkedDecisions: number;
      /** Earlier answers recorded for this work item, so reopening the panel keeps them. */
      responses?: Record<string, Answer>;
    };

const NOTE_MAX = 500;
const match = (confidence: number) => `${Math.round(confidence * 100)}% match`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const day = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('en', { dateStyle: 'medium' });
};

const OUTCOME_TEXT: Record<Outcome, string> = {
  Acknowledged: 'Acknowledged',
  'Change proposed': 'Change proposed',
};

function FindingCard({ finding, issueKey, recorded }: { finding: ConflictFinding; issueKey: string; recorded?: Answer }) {
  const [busy, setBusy] = useState<Outcome>();
  const [answer, setAnswer] = useState<Answer | undefined>(recorded);
  const [changing, setChanging] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const proposeRef = useRef<HTMLButtonElement>(null);
  const titleId = `ip-${finding.decisionId}`;
  const noteId = `${titleId}-note`;

  useEffect(() => {
    if (proposing) noteRef.current?.focus();
  }, [proposing]);

  const respond = async (next: Outcome, text = '') => {
    setBusy(next);
    setError(undefined);
    try {
      const d = await api.invoke<Decision>('conflict.respond', { decisionId: finding.decisionId, outcome: next, ...(text && { note: text }) });
      const link = d.links.find((l) => l.issueKey === issueKey);
      setAnswer({ outcome: link?.outcome ?? next, at: link?.at ?? new Date().toISOString(), note: link?.note ?? (text || undefined) });
      setChanging(false);
      setProposing(false);
      setNote('');
      if (next === 'Change proposed') {
        await api.openTrailGuide(`Draft a proposal to change ${finding.decisionId} for ${issueKey}. What should change and why: ${text}`);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(undefined);
    }
  };

  const cancel = () => {
    setProposing(false);
    setNote('');
    setError(undefined);
    // The textarea unmounts, so keyboard focus goes back to the button that opened it.
    requestAnimationFrame(() => proposeRef.current?.focus());
  };

  const showAnswer = answer && !changing;

  return (
    <article className="dt-card ip-finding" aria-labelledby={titleId}>
      <div className="ip-finding__head">
        <span className="ip-clash-tag">
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 2.5l6 11H2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M8 7v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Conflicts with {finding.decisionId}
        </span>
        <span className="ip-match">{match(finding.confidence)}</span>
      </div>
      <h3 id={titleId}>{finding.decisionTitle}</h3>

      <div className="ip-work">
        <p className="ip-work__label">This work says</p>
        <blockquote className="ip-work__quote">“{finding.workQuote}”</blockquote>
      </div>
      {finding.statement && (
        <p className="ip-reason">
          <strong>The team decided:</strong> {finding.statement}
        </p>
      )}
      {finding.setAside && (
        <p className="ip-reason">
          <strong>{finding.setAside.option}</strong> was set aside: {finding.setAside.whyNot}
        </p>
      )}

      <EvidencePin evidence={finding.evidence} />

      {showAnswer ? (
        <div className="ip-outcome" role="status">
          <p className="ip-outcome__line">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              {OUTCOME_TEXT[answer.outcome]}
              {day(answer.at) && ` on ${day(answer.at)}`}
            </span>
          </p>
          {answer.note && <p className="ip-outcome__note">{answer.note}</p>}
          <button type="button" className="dt-btn dt-btn--ghost ip-change" onClick={() => setChanging(true)}>
            Change answer
          </button>
        </div>
      ) : proposing ? (
        <form
          className="ip-propose"
          onSubmit={(e) => {
            e.preventDefault();
            void respond('Change proposed', note.trim());
          }}
        >
          <label className="dt-label" htmlFor={noteId}>
            What should change and why?
          </label>
          <textarea
            id={noteId}
            ref={noteRef}
            className="dt-textarea"
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            disabled={!!busy}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && !busy && cancel()}
          />
          <p className="ip-count" aria-hidden="true">
            {note.length}/{NOTE_MAX}
          </p>
          <div className="ip-actions">
            <button type="submit" className="dt-btn dt-btn--primary" disabled={!!busy || !note.trim()}>
              {busy ? 'Saving' : 'Send'}
            </button>
            <button type="button" className="dt-btn dt-btn--secondary" disabled={!!busy} onClick={cancel}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="ip-actions">
          <button ref={proposeRef} type="button" className="dt-btn dt-btn--primary" disabled={!!busy} onClick={() => setProposing(true)}>
            Propose a change
          </button>
          <button type="button" className="dt-btn dt-btn--secondary" disabled={!!busy} onClick={() => respond('Acknowledged')}>
            {busy === 'Acknowledged' ? 'Saving' : 'Acknowledge'}
          </button>
          {answer && (
            <button type="button" className="dt-btn dt-btn--ghost" disabled={!!busy} onClick={() => setChanging(false)}>
              Keep current answer
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="ip-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

export default function App({ ctx }: { ctx: UiContext }) {
  const [load, setLoad] = useState<Load<Panel>>({ state: 'loading' });
  const issueKey: string = ctx.extension.issue?.key ?? '';

  const run = useCallback((resolver: 'conflict.getReport' | 'conflict.recheck') => {
    setLoad({ state: 'loading' });
    api
      .invoke<Panel>(resolver)
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((e) => setLoad({ state: 'error', message: errorText(e) }));
  }, []);
  useEffect(() => run('conflict.getReport'), [run]);

  if (load.state === 'loading') return <Loading label="Checking this work against team decisions" />;
  if (load.state === 'error') return <ErrorState message={load.message} onRetry={() => run('conflict.getReport')} />;

  if (load.data.disabled) {
    return (
      <Empty title="Conflict checks are off">
        <p>Conflict checks are off for {load.data.projectKey}. An admin can turn them on in DecisionTrail settings.</p>
      </Empty>
    );
  }

  const { report, threshold, checkedDecisions, responses = {} } = load.data;
  if (!checkedDecisions) {
    return (
      <Empty title="No accepted decisions yet">
        <p>Open a Confluence page with meeting notes, choose Find decisions, and accept the ones your team follows.</p>
      </Empty>
    );
  }

  const warnings = report.findings.filter((f) => f.confidence >= threshold);
  const related = report.findings.filter((f) => f.confidence < threshold);

  return (
    <main className="ip">
      <div className="ip-top">
        <p>Checked against {plural(checkedDecisions, 'accepted decision')}</p>
        <button type="button" className="dt-btn dt-btn--ghost" onClick={() => run('conflict.recheck')}>
          Check again
        </button>
      </div>

      {warnings.length ? (
        warnings.map((f) => <FindingCard key={f.decisionId} finding={f} issueKey={issueKey} recorded={responses[f.decisionId]} />)
      ) : (
        <div className="dt-state ip-clear">
          <span className="ip-clear__steps" aria-hidden="true">
            <Footprint />
            <Footprint />
          </span>
          <h2>On the trail</h2>
          <p>No accepted decision conflicts with this work item.</p>
        </div>
      )}

      {related.length > 0 && (
        <details className="ip-related">
          <summary>Possibly related ({related.length})</summary>
          <ul>
            {related.map((f) => (
              <li key={f.decisionId}>
                <span className="ip-related__id">{f.decisionId}</span> {f.decisionTitle}
                <span className="ip-match">{match(f.confidence)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

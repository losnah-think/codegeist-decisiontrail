import type { ReactNode } from 'react';
import { api, pageUrl } from '../api';
import type { DecisionStatus, Evidence } from '../types';

/** The identity motif: one small footprint. */
export function Footprint({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <ellipse cx="8" cy="10.5" rx="3.6" ry="4.8" fill="currentColor" />
      <circle cx="4.6" cy="3.6" r="1.2" fill="currentColor" />
      <circle cx="7" cy="2.4" r="1.25" fill="currentColor" />
      <circle cx="9.6" cy="2.6" r="1.15" fill="currentColor" />
      <circle cx="11.7" cy="4" r="1" fill="currentColor" />
    </svg>
  );
}

const STATUS_ICON: Record<DecisionStatus, ReactNode> = {
  Accepted: <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  Proposed: <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2.2" />,
  Superseded: <path d="M4 6h7l-2.5-2.5M12 10H5l2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />,
  Rejected: <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
};

export function StatusChip({ status }: { status: DecisionStatus }) {
  return (
    <span className={`dt-chip dt-chip--${status}`}>
      <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {STATUS_ICON[status]}
      </svg>
      {status}
    </span>
  );
}

/** Evidence pin: the verbatim source paragraph and a way back to it. */
export function EvidencePin({ evidence }: { evidence: Evidence }) {
  return (
    <figure className="dt-pin">
      <svg className="dt-pin__icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <circle className="dt-pin__head" cx="9" cy="6.5" r="4.5" stroke="currentColor" strokeWidth="1.4" />
        <path d="M9 11v5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <blockquote className="dt-pin__quote">“{evidence.quote}”</blockquote>
      <figcaption className="dt-pin__source">
        From{' '}
        <button type="button" onClick={() => api.navigate(pageUrl(evidence.pageId))}>
          {evidence.pageTitle}
        </button>
        , paragraph {evidence.blockIndex + 1}
      </figcaption>
    </figure>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="dt-state" role="status">
      <span className="dt-steps" aria-hidden="true">
        <Footprint />
        <Footprint />
        <Footprint />
      </span>
      <p>{label}</p>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="dt-state">
      <span className="dt-steps" aria-hidden="true" style={{ color: 'var(--dt-line-strong)' }}>
        <Footprint />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="dt-state dt-state--error" role="alert">
      <h2>Something went off the trail</h2>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="dt-btn dt-btn--secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Data loading pattern shared by every module: state + reload. */
export type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Shared contract for every DecisionTrail surface (Confluence, Jira, Rovo, MCP).

export type DecisionStatus = 'Proposed' | 'Accepted' | 'Superseded' | 'Rejected';
export const DECISION_STATUSES: DecisionStatus[] = ['Proposed', 'Accepted', 'Superseded', 'Rejected'];

/** One readable block of a Confluence page, in document order. */
export interface Block {
  index: number;
  kind: 'paragraph' | 'heading' | 'listItem' | 'decision' | 'task' | 'tableCell' | 'quote';
  text: string;
}

/** Evidence pin: a verbatim quote and where it sits in the source page. */
export interface Evidence {
  pageId: string;
  pageTitle: string;
  spaceKey?: string;
  blockIndex: number;
  quote: string;
}

export interface Alternative {
  option: string;
  whyNot: string;
}

export interface HistoryEntry {
  at: string;
  by: string;
  action: 'created' | 'status' | 'superseded' | 'edited';
  from?: DecisionStatus;
  to?: DecisionStatus;
  note?: string;
}

export interface IssueLink {
  issueKey: string;
  outcome: 'Acknowledged' | 'Change proposed';
  by: string;
  at: string;
  note?: string;
}

export interface Decision {
  id: string; // DT-001
  title: string;
  statement: string;
  rationale: string;
  alternatives: Alternative[];
  topics: string[];
  status: DecisionStatus;
  evidence: Evidence;
  decidedBy?: string;
  decidedOn?: string; // YYYY-MM-DD as written in the source
  supersedes?: string;
  supersededBy?: string;
  confirmedBy: string; // accountId
  createdAt: string;
  updatedAt: string;
  history: HistoryEntry[];
  links: IssueLink[];
}

/** AI output before a human confirms it. Never stored on its own. */
export interface Candidate {
  title: string;
  statement: string;
  rationale: string;
  alternatives: Alternative[];
  topics: string[];
  evidence: Evidence;
  decidedBy?: string;
  decidedOn?: string;
  /** Existing accepted decision this one appears to replace, for a human to confirm. */
  possibleSupersedes?: { id: string; reason: string };
}

export interface ConflictFinding {
  decisionId: string;
  decisionTitle: string;
  confidence: number; // 0..1
  reason: string;
  /** Verbatim words from the work item that clash with the decision. */
  workQuote: string;
  evidence: Evidence;
  /** Panel only: stored decision text shown instead of the model's reason, which may echo other decisions. */
  statement?: string;
  /** Panel only: the set-aside alternative the work appears to propose. */
  setAside?: Alternative;
}

export interface ConflictReport {
  issueId: string;
  issueKey: string;
  checkedAt: string;
  /** Hash of summary + description, so updates that do not touch the text skip the model. */
  textHash: string;
  findings: ConflictFinding[];
}

/** Findings at or above this confidence are shown as warnings. */
export const CONFLICT_THRESHOLD = 0.6;

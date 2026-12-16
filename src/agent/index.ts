import { onlyVisible } from '../shared/access';
import { checkText } from '../conflict/check';
import { getDecision, getSettings, listDecisions } from '../shared/store';
import { DECISION_STATUSES, type Decision } from '../shared/types';

// Rovo action and MCP tool handlers. Every input comes from an LLM, so each one is validated here.

type Payload = Record<string, unknown> | undefined;

const MAX_RESULTS = 10;
const MAX_PLAN = 4000;
const ID_PATTERN = /^DT-\d{3,}$/;

const ACCESS_UNCONFIRMED =
  'DecisionTrail could not confirm which Confluence pages you can view, so it returns no decisions. ' +
  'If you are calling from an external AI client, open DecisionTrail in Confluence once and allow access, then try again.';

/** Decisions whose source page the invoking user can view, or null when that cannot be confirmed. */
async function visibleOrNull(decisions: Decision[]): Promise<Decision[] | null> {
  try {
    return await onlyVisible(decisions);
  } catch {
    return null;
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);

function score(d: Decision, terms: string[]): number {
  const strong = words(`${d.title} ${d.topics.join(' ')}`);
  const weak = words(`${d.statement} ${d.rationale} ${d.alternatives.map((a) => `${a.option} ${a.whyNot}`).join(' ')}`);
  // prefix match so "payment" finds "payments"
  const hits = (pool: string[], t: string) => (pool.some((w) => w.startsWith(t)) ? 1 : 0);
  return terms.reduce((sum, t) => sum + 3 * hits(strong, t) + hits(weak, t), 0);
}

const compact = (d: Decision) => ({
  id: d.id,
  title: d.title,
  status: d.status,
  statement: d.statement,
  topics: d.topics,
  decidedOn: d.decidedOn,
  decidedBy: d.decidedBy,
  supersededBy: d.supersededBy,
  source: { pageTitle: d.evidence.pageTitle, quote: d.evidence.quote, pageId: d.evidence.pageId },
});

export async function searchDecisions(payload: Payload, _context?: unknown) {
  const query = text(payload?.query);
  const wanted = text(payload?.status).toLowerCase();
  const status = DECISION_STATUSES.find((s) => s.toLowerCase() === wanted);

  const visible = await visibleOrNull(await listDecisions());
  if (!visible) return { decisions: [], message: ACCESS_UNCONFIRMED };

  const pool = status ? visible.filter((d) => d.status === status) : visible;
  const terms = [...new Set(words(query))];
  const ranked = terms.length
    ? pool
        .map((d) => ({ d, s: score(d, terms) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s || b.d.createdAt.localeCompare(a.d.createdAt))
        .map((r) => r.d)
    : [...pool].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const decisions = ranked.slice(0, MAX_RESULTS).map(compact);
  return decisions.length
    ? { decisions, totalMatches: ranked.length }
    : { decisions, message: 'The team has no recorded decision that matches.' };
}

export async function getDecisionAction(payload: Payload, _context?: unknown) {
  const id = text(payload?.decisionId).toUpperCase();
  if (!ID_PATTERN.test(id)) return { error: 'Decision ids look like DT-007.' };

  const decision = await getDecision(id);
  if (!decision) return { error: `No decision ${id} that you can view.` };
  const related = await Promise.all(
    [decision.supersedes, decision.supersededBy].map((r) => (r && ID_PATTERN.test(r) ? getDecision(r) : undefined)),
  );
  const visible = await visibleOrNull([decision, ...related.filter((r): r is Decision => !!r)]);
  if (!visible) return { error: ACCESS_UNCONFIRMED };
  // Same answer as a missing id, so the reply does not reveal that a hidden decision exists.
  if (!visible.some((d) => d.id === id)) return { error: `No decision ${id} that you can view.` };

  const titleOf = (rid?: string) => visible.find((d) => d.id === rid)?.title;
  // Related ids only when visible; Jira links and history stay out of tool output (they can name work the caller cannot see).
  const { links: _links, history: _history, supersedes, supersededBy, ...rest } = decision;
  return {
    ...rest,
    ...(titleOf(supersedes) && { supersedes, supersedesTitle: titleOf(supersedes) }),
    ...(titleOf(supersededBy) && { supersededBy, supersededByTitle: titleOf(supersededBy) }),
  };
}

export async function checkAgainstDecisions(payload: Payload, _context?: unknown) {
  const plan = text(payload?.plan);
  if (!plan) return { error: 'Send the planned work as text.' };
  if (plan.length > MAX_PLAN) return { error: `The plan is longer than ${MAX_PLAN} characters. Send only the part that describes the change.` };

  const visible = await visibleOrNull(await listDecisions());
  if (!visible) return { findings: [], summary: ACCESS_UNCONFIRMED };

  const { conflictThreshold } = await getSettings();
  const findings = (await checkText(plan, visible))
    // same cut-off as the Jira warning, so people and coding agents get one verdict
    .filter((f) => f.confidence >= conflictThreshold)
    .map((f) => ({
      decisionId: f.decisionId,
      title: f.decisionTitle,
      confidencePercent: Math.round(f.confidence * 100),
      reason: f.reason,
      clashingWords: f.workQuote,
      source: { quote: f.evidence.quote, pageTitle: f.evidence.pageTitle },
    }));
  const summary = findings.length
    ? `This plan conflicts with ${findings.length} accepted decision${findings.length > 1 ? 's' : ''}: ${findings.map((f) => f.decisionId).join(', ')}.`
    : 'No accepted decision conflicts with this plan.';
  return { findings, summary };
}

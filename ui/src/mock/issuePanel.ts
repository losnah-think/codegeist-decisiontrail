import { CONFLICT_THRESHOLD, type ConflictReport, type Decision, type IssueLink } from '../types';
import { fixtureDecisions } from './fixtures';
import type { MockHandler } from './index';

const byId = (id: string) => fixtureDecisions.find((d) => d.id === id)!;

const report = (): ConflictReport => ({
  issueId: '20017',
  issueKey: 'ORB-17',
  checkedAt: new Date().toISOString(),
  textHash: 'mock',
  findings: [
    {
      decisionId: 'DT-001',
      decisionTitle: byId('DT-001').title,
      confidence: 0.86,
      reason: '',
      statement: 'All order and payment records live in PostgreSQL.',
      setAside: { option: 'MongoDB', whyNot: 'No multi-document transactions in our managed tier, and nobody on call knows it.' },
      workQuote: 'move order storage to MongoDB',
      evidence: byId('DT-001').evidence,
    },
    {
      decisionId: 'DT-003',
      decisionTitle: byId('DT-003').title,
      confidence: 0.32,
      reason: '',
      statement: 'Failed card charges are retried at most twice, 10 minutes apart.',
      workQuote: 'for faster writes',
      evidence: byId('DT-003').evidence,
    },
  ],
});

// Answers given in this preview session, so Check again or reopening shows them like the real resolver does.
const answers: Record<string, Pick<IssueLink, 'outcome' | 'at' | 'note'>> = {};

export const resetIssuePanelMock = () => Object.keys(answers).forEach((k) => delete answers[k]);

// ?disabled=1 previews a project that admins left out of conflict checks.
const panel = () =>
  new URLSearchParams(location.search).has('disabled')
    ? { disabled: true, projectKey: 'ORB' }
    : {
        report: report(),
        threshold: CONFLICT_THRESHOLD,
        checkedDecisions: fixtureDecisions.filter((d) => d.status === 'Accepted').length,
        responses: answers,
      };

export const issuePanelMocks: Record<string, MockHandler> = {
  'conflict.getReport': panel,
  'conflict.recheck': panel,
  'conflict.respond': ({ decisionId, outcome, note }): Decision => {
    const d = structuredClone(byId(decisionId));
    const text = typeof note === 'string' ? note.trim().slice(0, 500) : '';
    const link: IssueLink = { issueKey: 'ORB-17', outcome, by: 'demo-user', at: new Date().toISOString(), ...(text && { note: text }) };
    answers[decisionId] = { outcome, at: link.at, ...(text && { note: text }) };
    d.links = [...d.links.filter((l) => l.issueKey !== 'ORB-17'), link];
    return d;
  },
};

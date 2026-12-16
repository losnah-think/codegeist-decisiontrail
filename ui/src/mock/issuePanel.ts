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

const panel = () => ({
  report: report(),
  threshold: CONFLICT_THRESHOLD,
  checkedDecisions: fixtureDecisions.filter((d) => d.status === 'Accepted').length,
});

export const issuePanelMocks: Record<string, MockHandler> = {
  'conflict.getReport': panel,
  'conflict.recheck': panel,
  'conflict.respond': ({ decisionId, outcome, note }): Decision => {
    const d = structuredClone(byId(decisionId));
    const link: IssueLink = { issueKey: 'ORB-17', outcome, by: 'demo-user', at: new Date().toISOString(), note };
    d.links = [...d.links.filter((l) => l.issueKey !== 'ORB-17'), link];
    return d;
  },
};

import type { Candidate, Decision } from '../types';
import type { MockHandler } from './index';

// Synthetic page from the fictional "Orbit" checkout team.
const pageId = '1006';
const pageTitle = 'Checkout sync, 15 Dec';
const pin = (blockIndex: number, quote: string) => ({ pageId, pageTitle, blockIndex, quote });

const candidates: Candidate[] = [
  {
    title: 'Partner order events go through a queue',
    statement: 'Order status webhooks are sent from a retrying queue instead of straight from checkout.',
    rationale: 'Two partner outages last week blocked checkout while it waited on their endpoints.',
    alternatives: [{ option: 'Send webhooks inline', whyNot: 'A slow partner endpoint holds up the customer at checkout.' }],
    topics: ['webhooks', 'partners', 'checkout'],
    evidence: pin(4, 'Send order status webhooks from a retrying queue, not inline from checkout.'),
    decidedBy: 'Jun (API owner)',
    decidedOn: '2026-12-15',
  },
  {
    title: 'Order history moves to the analytics store',
    statement: 'Orders older than 18 months are moved out of PostgreSQL into the analytics store.',
    rationale: 'The orders table doubled this year and most reads only touch recent orders.',
    alternatives: [{ option: 'Keep everything in PostgreSQL', whyNot: 'Backups now take over four hours.' }],
    topics: ['database', 'orders'],
    evidence: pin(7, 'Orders older than 18 months move out of PostgreSQL into the analytics store.'),
    decidedBy: 'Mina (tech lead)',
    possibleSupersedes: { id: 'DT-001', reason: 'DT-001 keeps every order record in PostgreSQL.' },
  },
  {
    title: 'Card retry alerts page the payments on-call',
    statement: 'A second failed card retry raises an alert for the payments on-call.',
    rationale: 'Silent retry failures were only noticed in the weekly report.',
    alternatives: [],
    topics: ['payments', 'alerts'],
    evidence: pin(11, 'If the second card retry fails, page the payments on-call.'),
  },
];

let next = 6;

export const extractMocks: Record<string, MockHandler> = {
  'extract.findCandidates': () => ({ pageId, pageTitle, blockCount: 14, candidates }),
  'extract.confirm': ({ candidate, status, supersedes }) => {
    const now = new Date().toISOString();
    const { possibleSupersedes: _hint, ...fields } = candidate as Candidate;
    const decision: Decision = {
      ...fields,
      id: `DT-${String(next++).padStart(3, '0')}`,
      status,
      supersedes,
      confirmedBy: 'demo-user',
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, by: 'demo-user', action: 'created', to: status }],
      links: [],
    };
    return decision;
  },
};

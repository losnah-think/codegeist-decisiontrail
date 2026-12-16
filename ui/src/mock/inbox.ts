import type { Candidate, Decision, InboxEntry } from '../types';
import type { MockHandler } from './index';

// Synthetic pages from the fictional "Orbit" checkout team, found by the background scan.
const pin = (pageId: string, pageTitle: string, blockIndex: number, quote: string) => ({ pageId, pageTitle, blockIndex, quote });
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

const entries: InboxEntry[] = [
  {
    pageId: '1006',
    pageTitle: 'Checkout sync, 15 Dec',
    spaceKey: 'ORB',
    pageVersion: 3,
    detectedAt: hoursAgo(2),
    candidates: [
      {
        title: 'Partner order events go through a queue',
        statement: 'Order status webhooks are sent from a retrying queue instead of straight from checkout.',
        rationale: 'Two partner outages last week blocked checkout while it waited on their endpoints.',
        alternatives: [{ option: 'Send webhooks inline', whyNot: 'A slow partner endpoint holds up the customer at checkout.' }],
        topics: ['webhooks', 'partners', 'checkout'],
        evidence: pin('1006', 'Checkout sync, 15 Dec', 4, 'Send order status webhooks from a retrying queue, not inline from checkout.'),
        decidedBy: 'Jun (API owner)',
        decidedOn: '2026-12-15',
      },
      {
        title: 'Card retry alerts page the payments on-call',
        statement: 'A second failed card retry raises an alert for the payments on-call.',
        rationale: 'Silent retry failures were only noticed in the weekly report.',
        alternatives: [],
        topics: ['payments', 'alerts'],
        evidence: pin('1006', 'Checkout sync, 15 Dec', 11, 'If the second card retry fails, page the payments on-call.'),
      },
    ],
  },
  {
    pageId: '1005',
    pageTitle: 'Release retro, 8 Dec',
    spaceKey: 'ORB',
    pageVersion: 2,
    detectedAt: '2026-12-08T16:10:00.000Z',
    candidates: [
      {
        title: 'Freeze checkout deploys on Fridays',
        statement: 'Checkout changes are not deployed after 12:00 on Fridays.',
        rationale: 'Both rollbacks this quarter started from a Friday afternoon deploy with a thin on-call.',
        alternatives: [{ option: 'Deploy any time with a feature flag', whyNot: 'Flags do not cover schema changes.' }],
        topics: ['releases', 'checkout'],
        evidence: pin('1005', 'Release retro, 8 Dec', 6, 'No checkout deploys after noon on Fridays.'),
        decidedBy: 'Mina (tech lead)',
      },
    ],
  },
];

let next = 6;

function take(pageId: string, quote: string): Candidate {
  const entry = entries.find((e) => e.pageId === pageId);
  const c = entry?.candidates.find((x) => x.evidence.quote === quote);
  if (!entry || !c) throw new Error('This suggestion is no longer in the inbox');
  entry.candidates = entry.candidates.filter((x) => x !== c);
  return c;
}

export const inboxMocks: Record<string, MockHandler> = {
  'inbox.list': () => structuredClone(entries.filter((e) => e.candidates.length)),
  'inbox.count': () => entries.reduce((n, e) => n + e.candidates.length, 0),
  'inbox.accept': ({ pageId, quote, candidate, status }) => {
    const stored = take(pageId, quote);
    const now = new Date().toISOString();
    const decision: Decision = {
      ...stored,
      ...(candidate as Partial<Candidate>),
      evidence: stored.evidence,
      id: `DT-${String(next++).padStart(3, '0')}`,
      status,
      confirmedBy: 'demo-user',
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, by: 'demo-user', action: 'created', to: status }],
      links: [],
    };
    return decision;
  },
  'inbox.dismiss': ({ pageId, quote }) => {
    take(pageId, quote);
    return { ok: true };
  },
};

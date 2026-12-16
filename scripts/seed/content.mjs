// 가상의 결제팀 "Orbit"의 회의록과 Jira 작업. 실제 회사·사람 이름 없음.
let n = 0;
const id = () => `seed-${++n}`;
const text = (t) => ({ type: 'text', text: t });
const para = (t) => ({ type: 'paragraph', content: [text(t)] });
const head = (t) => ({ type: 'heading', attrs: { level: 2 }, content: [text(t)] });
const bullets = (items) => ({ type: 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [para(t)] })) });
const decisions = (items) => ({
  type: 'decisionList',
  attrs: { localId: id() },
  content: items.map((t) => ({ type: 'decisionItem', attrs: { localId: id(), state: 'DECIDED' }, content: [text(t)] })),
});
const tasks = (items) => ({
  type: 'taskList',
  attrs: { localId: id() },
  content: items.map((t) => ({ type: 'taskItem', attrs: { localId: id(), state: 'TODO' }, content: [text(t)] })),
});
const doc = (...content) => ({ version: 1, type: 'doc', content });

export const pages = [
  {
    title: 'Checkout architecture review, 3 Nov',
    body: doc(
      head('Attendees'),
      para('Maya (engineering lead), Theo (backend), Priya (payments), Jonas (SRE), Lena (product manager)'),
      head('Agenda'),
      bullets(['Where order and payment data lives', 'Database options for the next two years', 'Ownership of the migration plan']),
      head('Context'),
      para('Order volume doubled since spring and the current mix of stores makes reporting slow and reconciliation painful.'),
      para('Lena asked for one answer on storage so that the finance export and the partner APIs can rely on it.'),
      head('Discussion'),
      para('Theo presented the current layout: orders in PostgreSQL, payment events in a second relational schema, and session data in memory.'),
      para('Priya raised that refunds touch the order row and the payment row in the same step, so a partial failure leaves the books wrong.'),
      para('MongoDB was considered for faster writes on the order table. Jonas pointed out that our managed tier has no multi-document transactions, so a refund could not be applied atomically, and nobody on call has run it in production.'),
      para('The group set MongoDB aside because of multi-document transactions and the on-call gap, and agreed that write speed can be fixed with indexes and batching.'),
      para('Maya noted that a single store keeps the finance export simple and lets one team own backups.'),
      head('Decisions'),
      decisions(['We will keep every order and payment record in PostgreSQL.']),
      head('Action items'),
      tasks(['Theo: write the index and batching plan for the order table by 17 Nov', 'Jonas: confirm backup and restore time for the current PostgreSQL cluster', 'Lena: tell the finance team that the export format stays unchanged']),
      head('Open questions'),
      bullets(['Do we need read replicas before the holiday peak?', 'Who owns the data retention policy?']),
      para('Next review is planned for January.'),
    ),
  },
  {
    title: 'Partner API sync, 10 Nov',
    body: doc(
      head('Attendees'),
      para('Maya (engineering lead), Omar (partner integrations), Sana (backend), Lena (product manager)'),
      head('Agenda'),
      bullets(['State of the partner API', 'Style of the public API', 'Documentation for partners']),
      head('Discussion'),
      para('Omar reported that three partners are live and two more start integration in December.'),
      para('Partners asked whether we would offer GraphQL. Sana explained that every partner today uses plain HTTP clients, and a second style would double the test and support work.'),
      para('Lena shared that partners value stable, documented behavior more than flexible queries.'),
      para('The group agreed to keep one style and to publish a machine-readable description so partners can generate clients.'),
      head('Decisions'),
      decisions(['Partner APIs stay REST and ship an OpenAPI file.']),
      head('Action items'),
      tasks(['Sana: generate the first OpenAPI file from the current routes by 24 Nov', 'Omar: send the file to the three live partners', 'Lena: add the API style to the partner onboarding page']),
      head('Notes'),
      bullets(['Rate limits stay as they are for now', 'Omar will collect partner feedback on pagination']),
      para('Next sync is on 1 Dec.'),
    ),
  },
  {
    title: 'Payments incident review, 20 Nov',
    body: doc(
      head('Attendees'),
      para('Priya (payments), Jonas (SRE), Theo (backend), Maya (engineering lead)'),
      head('Summary'),
      para('On 14 Nov the card provider returned timeouts for 40 minutes. Our checkout retried failed charges without a limit, and some customers were charged twice.'),
      head('Timeline'),
      bullets(['14:05 first timeout from the card provider', '14:12 retry queue starts to grow', '14:31 support receives the first double-charge report', '14:45 Jonas pauses the retry worker', '14:50 provider recovers']),
      head('Discussion'),
      para('Priya explained that the retry worker had no cap, so each timeout created a new attempt every minute.'),
      para('Theo suggested using an idempotency key for every charge, which the provider supports.'),
      para('Jonas asked for a hard limit so a long outage cannot produce hundreds of attempts per order.'),
      para('The group discussed retrying until success and rejected it, because a customer cannot tell a slow charge from a failed one.'),
      head('Decisions'),
      decisions(['Retry a failed card charge no more than two times, ten minutes apart.']),
      head('Action items'),
      tasks(['Priya: refund the double charges by 22 Nov', 'Theo: add an idempotency key to every charge request', 'Jonas: alert when the retry queue is longer than 50 items']),
      head('Open questions'),
      bullets(['Should we show customers a pending state while a charge is retried?']),
      para('Follow-up review is planned after the next card provider incident drill.'),
    ),
  },
  {
    title: 'Partner API sync, 1 Dec',
    body: doc(
      head('Attendees'),
      para('Maya (engineering lead), Omar (partner integrations), Sana (backend), Lena (product manager)'),
      head('Agenda'),
      bullets(['Partner feedback since the OpenAPI file', 'Order status updates', 'December onboarding']),
      head('Discussion'),
      para('Omar reported that all partners now generate clients from the OpenAPI file and the feedback is positive.'),
      para('Partners poll the order status endpoint every minute. This creates load and still leaves them a minute behind.'),
      para('Sana proposed pushing status changes to a partner address with signed webhooks, and keeping REST for everything else.'),
      para('This changes the 10 Nov call, which said partner APIs only stay REST. The group agreed that the new decision replaces the 10 Nov decision, because REST alone no longer covers status updates.'),
      head('Decisions'),
      decisions(['Keep REST, and push order status changes to partners with webhooks.']),
      head('Action items'),
      tasks(['Sana: design the webhook payload and signature by 12 Dec', 'Omar: ask each partner for a webhook address', 'Lena: update the partner documentation']),
      head('Notes'),
      bullets(['Webhooks are retried with backoff for up to one day', 'The OpenAPI file will list the webhook payload']),
      para('Next sync is planned for January.'),
    ),
  },
  {
    title: 'Release retro, 8 Dec',
    body: doc(
      head('Attendees'),
      para('Maya (engineering lead), Theo (backend), Jonas (SRE), Lena (product manager), Ana (QA)'),
      head('What went well'),
      bullets(['The November release shipped without a rollback', 'Smoke tests caught a broken coupon rule before release']),
      head('What did not go well'),
      bullets(['Two release flags from the summer were still in the code', 'Nobody knew who could remove the old shipping flag']),
      head('Discussion'),
      para('Ana counted 14 release flags in the checkout code, and only 6 of them are still in use.'),
      para('Theo said that old flags make tests harder, because each flag doubles the paths to cover.'),
      para('Jonas suggested that every flag has a named owner and a removal date.'),
      head('Proposal'),
      para('Proposal: each release flag has an owner and is deleted 30 days after full rollout.'),
      para('Lena asked the team to try this for one release before it becomes a rule.'),
      head('Action items'),
      tasks(['Theo: list all flags with an owner by 15 Dec', 'Ana: add a flag check to the release checklist', 'Maya: bring the proposal back at the next retro']),
      head('Ideas'),
      bullets(['A weekly report of flags older than 30 days']),
      para('The proposal is not a decision yet.'),
    ),
  },
  {
    title: 'Checkout sync, 15 Dec',
    body: doc(
      head('Attendees'),
      para('Maya (engineering lead), Theo (backend), Priya (payments), Sana (backend), Lena (product manager)'),
      head('Agenda'),
      bullets(['Checkout session storage', 'Analytics events', 'Holiday readiness']),
      head('Discussion'),
      para('Theo reported that checkout sessions are kept in application memory, so a deploy logs out customers who are paying.'),
      para('Sana suggested moving sessions to Redis, which survives deploys and is already used for rate limits.'),
      para('Priya asked how long a session should live. The payment page times out after 30 minutes, so the session should match.'),
      para('Lena asked whether analytics events could go to the same store as orders. Theo said that event volume is far higher and would slow the order table.'),
      head('Decisions'),
      decisions(['Cache checkout sessions in Redis for 30 minutes.', 'Order data stays in PostgreSQL, while analytics events may go to a separate store.']),
      head('Open questions'),
      bullets(['Which store should receive the analytics events?', 'Do we need a second Redis node for the holiday peak?', 'Who reviews the retention period for analytics events?']),
      head('Ideas'),
      bullets(['Show a saved cart banner when a session was restored']),
      head('Action items'),
      tasks(['Sana: move session storage to Redis behind a flag by 19 Dec', 'Theo: draft the analytics event schema', 'Priya: test a payment during a deploy']),
      para('Next sync is on 5 Jan.'),
    ),
  },
];

const issue = (summary, ...paras) => ({ summary, description: doc(...paras.map(para)) });

export const issues = [
  issue(
    'Move order storage to MongoDB for faster writes',
    'Order writes slow down at peak. Move the order and payment tables to MongoDB so writes are faster and the schema is flexible.',
    'Plan: add a MongoDB cluster, migrate existing orders, and switch the checkout service to the new store.',
  ),
  issue(
    'Retry card charges until they succeed',
    'Customers see failed payments when the card provider is slow. Keep retrying each charge until the provider accepts it.',
    'Plan: remove the attempt cap in the retry worker and retry every minute.',
  ),
  issue(
    'Send a webhook when an order ships',
    'Partners want to know when an order ships without polling. Send a signed webhook to the partner address when the status changes to shipped.',
    'Plan: add the event to the order status flow and retry failed deliveries with backoff.',
  ),
  issue('Rename checkout button copy', 'Change the label of the final checkout button from "Pay now" to "Place order". No logic changes.'),
];

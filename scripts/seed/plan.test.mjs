import test from 'node:test';
import assert from 'node:assert/strict';
import { planSeed } from './plan.mjs';
import { pages, issues } from './content.mjs';

const content = { pages: [{ title: 'A' }, { title: 'B' }], issues: [{ summary: 'X' }] };

test('creates everything when nothing exists', () => {
  const plan = planSeed(content, { pages: [], issues: [] });
  assert.deepEqual(plan.map((p) => p.action), ['create', 'create', 'create']);
});

test('skips existing titles, case-insensitive', () => {
  const plan = planSeed(content, { pages: [' a '], issues: ['x'] });
  assert.deepEqual(plan.map((p) => `${p.kind}:${p.title}:${p.action}`), ['page:A:skip', 'page:B:create', 'issue:X:skip']);
});

test('a page title does not skip an issue with the same text', () => {
  const plan = planSeed({ pages: [{ title: 'Z' }], issues: [{ summary: 'Z' }] }, { pages: ['Z'], issues: [] });
  assert.deepEqual(plan.map((p) => p.action), ['skip', 'create']);
});

// 아래는 content.mjs 검증: 인용 원문, 블록 수, 작업 4건
const LEAF = new Set(['paragraph', 'heading', 'decisionItem', 'taskItem', 'codeBlock']);
const blocks = (node, out = []) => {
  if (LEAF.has(node.type)) {
    const t = (function flat(n) { return n.type === 'text' ? n.text : (n.content ?? []).map(flat).join(''); })(node).replace(/\s+/g, ' ').trim();
    if (t) out.push({ type: node.type, text: t });
    return out;
  }
  (node.content ?? []).forEach((c) => blocks(c, out));
  return out;
};
const page = (title) => blocks(pages.find((p) => p.title === title).body);

const quotes = {
  'Checkout architecture review, 3 Nov': 'We will keep every order and payment record in PostgreSQL.',
  'Partner API sync, 10 Nov': 'Partner APIs stay REST and ship an OpenAPI file.',
  'Payments incident review, 20 Nov': 'Retry a failed card charge no more than two times, ten minutes apart.',
  'Partner API sync, 1 Dec': 'Keep REST, and push order status changes to partners with webhooks.',
  'Release retro, 8 Dec': 'Proposal: each release flag has an owner and is deleted 30 days after full rollout.',
};

for (const [title, quote] of Object.entries(quotes)) {
  test(`quote appears verbatim in one block: ${title}`, () => {
    assert.ok(page(title).some((b) => b.text.includes(quote)));
  });
}

test('3 Nov quote is a decisionItem and MongoDB is discussed', () => {
  const b = page('Checkout architecture review, 3 Nov');
  assert.ok(b.some((x) => x.type === 'decisionItem' && x.text === quotes['Checkout architecture review, 3 Nov']));
  assert.ok(b.some((x) => x.text.includes('MongoDB') && x.text.includes('multi-document transactions')));
});

test('15 Dec page has the two live decisions', () => {
  const b = page('Checkout sync, 15 Dec').filter((x) => x.type === 'decisionItem');
  assert.equal(b.length, 2);
  assert.ok(b[0].text.includes('Redis') && b[0].text.includes('30 minutes'));
});

test('every page has 15 to 40 blocks and 4 issues exist', () => {
  assert.equal(pages.length, 6);
  for (const p of pages) {
    const n = blocks(p.body).length;
    assert.ok(n >= 15 && n <= 40, `${p.title}: ${n}`);
  }
  assert.equal(issues.length, 4);
});

#!/usr/bin/env node
// 사용: node scripts/seed/seed.mjs --site <name>.atlassian.net --space <KEY> --project <KEY> [--dry-run] [--create-missing]
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { pages, issues } from './content.mjs';
import { planSeed } from './plan.mjs';

const SERVICE = 'atlassian-seed';
const die = (msg) => { console.error(msg); process.exit(1); };

const { values: a } = parseArgs({ options: { site: { type: 'string' }, space: { type: 'string' }, project: { type: 'string' }, 'dry-run': { type: 'boolean' }, 'create-missing': { type: 'boolean' } } });
if (!a.site || !a.space || !a.project) die('사용: node scripts/seed/seed.mjs --site <name>.atlassian.net --space <KEY> --project <KEY> [--dry-run] [--create-missing]');
if (!/^[a-z0-9-]+\.atlassian\.net$/i.test(a.site)) die('--site 형식이 올바르지 않습니다 (예: mysite.atlassian.net)');
if (!/^[A-Za-z0-9~]+$/.test(a.space) || !/^[A-Z][A-Z0-9]{1,9}$/.test(a.project)) die('--space 또는 --project 키 형식이 올바르지 않습니다');

const sec = (args) => { try { return execFileSync('security', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
const email = sec(['find-generic-password', '-s', SERVICE]).match(/"acct"<blob>="(.*)"/)?.[1];
const token = sec(['find-generic-password', '-s', SERVICE, '-w']).trim();
if (!email || !token) die(`키체인에 ${SERVICE} 자격 증명이 없습니다. README의 '자격 증명 등록'을 먼저 실행하세요.`);

const base = `https://${a.site}`;
const auth = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, ok: res.ok, json: text ? JSON.parse(text) : {} };
}
const must = (r, what) => { if (!r.ok) die(`${what} 실패 (HTTP ${r.status})`); return r.json; };

// 기존 항목 조회(읽기 전용)
let space = must(await call('GET', `/wiki/api/v2/spaces?keys=${encodeURIComponent(a.space)}`), '스페이스 조회').results?.[0];
let projectExists = (await call('GET', `/rest/api/3/project/${a.project}`)).ok;
if ((!space || !projectExists) && !a['create-missing']) die(`스페이스 ${a.space} 또는 프로젝트 ${a.project}가 없습니다. --create-missing으로 만들 수 있습니다`);
if (a['dry-run'] && (!space || !projectExists)) {
  if (!space) console.log(`plan    space create ${a.space} (Orbit Checkout)`);
  if (!projectExists) console.log(`plan    project create ${a.project} (Orbit)`);
  process.exit(0);
}
if (!space) {
  space = must(await call('POST', '/wiki/api/v2/spaces', { name: 'Orbit Checkout', key: a.space, description: { value: 'Synthetic demo team for DecisionTrail', representation: 'plain' } }), '스페이스 생성');
  console.log(`created          space ${a.space}`);
}
if (!projectExists) {
  const me = must(await call('GET', '/rest/api/3/myself'), '사용자 조회');
  must(await call('POST', '/rest/api/3/project', { key: a.project, name: 'Orbit', projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId: me.accountId }), '프로젝트 생성');
  console.log(`created          project ${a.project}`);
}
const existingPages = [];
for (let path = `/wiki/api/v2/spaces/${space.id}/pages?limit=250`; path; ) {
  const j = must(await call('GET', path), '페이지 목록 조회');
  existingPages.push(...j.results.map((p) => p.title));
  path = j._links?.next ?? null; // next는 /wiki/api/v2/... 형태의 절대 경로
}
const existingIssues = [];
for (let next; ; ) {
  const j = must(await call('POST', '/rest/api/3/search/jql', { jql: `project = "${a.project}"`, fields: ['summary'], maxResults: 100, ...(next && { nextPageToken: next }) }), '작업 목록 조회');
  existingIssues.push(...j.issues.map((i) => i.fields.summary));
  if (!(next = j.nextPageToken)) break;
}

const plan = planSeed({ pages, issues }, { pages: existingPages, issues: existingIssues });
if (a['dry-run']) {
  for (const p of plan) console.log(`plan    ${p.kind.padEnd(5)} ${p.action.padEnd(6)} ${p.title}`);
  process.exit(0);
}

// 작업 유형: "Task", 없으면 하위 작업이 아닌 첫 유형
const types = must(await call('GET', `/rest/api/3/project/${a.project}`), '프로젝트 조회').issueTypes.filter((t) => !t.subtask);
const issueType = (types.find((t) => t.name === 'Task') ?? types[0])?.name;
if (!issueType) die('프로젝트에 사용할 작업 유형이 없습니다');

let failed = 0;
for (const p of plan) {
  let status = 'skipped';
  if (p.action === 'create') {
    const r = p.kind === 'page'
      ? await call('POST', '/wiki/api/v2/pages', { spaceId: space.id, status: 'current', title: p.title, body: { representation: 'atlas_doc_format', value: JSON.stringify(pages.find((x) => x.title === p.title).body) } })
      : await call('POST', '/rest/api/3/issue', { fields: { project: { key: a.project }, issuetype: { name: issueType }, summary: p.title, description: issues.find((x) => x.summary === p.title).description } });
    status = r.ok ? 'created' : `failed (HTTP ${r.status})`;
    if (!r.ok) failed++;
  }
  console.log(`${status.padEnd(16)} ${p.kind.padEnd(5)} ${p.title}`);
}
process.exit(failed ? 1 : 0);

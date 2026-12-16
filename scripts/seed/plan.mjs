/** 이미 있는 제목·요약은 건너뛰는 계획(멱등). 비교는 대소문자와 앞뒤 공백을 무시. */
export function planSeed(content, existing) {
  const norm = (s) => s.trim().toLowerCase();
  const have = { page: new Set((existing.pages ?? []).map(norm)), issue: new Set((existing.issues ?? []).map(norm)) };
  const row = (kind, title) => ({ kind, title, action: have[kind].has(norm(title)) ? 'skip' : 'create' });
  return [...content.pages.map((p) => row('page', p.title)), ...content.issues.map((i) => row('issue', i.summary))];
}

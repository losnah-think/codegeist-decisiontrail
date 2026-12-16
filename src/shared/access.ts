import api, { route } from '@forge/api';

/** Page ids the calling user can view. Throws when Confluence cannot answer, so callers fail closed. */
export async function visiblePageIds(pageIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(pageIds)];
  const visible = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100).join(',');
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages?id=${chunk}&limit=100`);
    if (!res.ok) throw new Error(`Page access check failed (${res.status})`);
    const body = (await res.json()) as { results?: { id: string | number }[] };
    (body.results ?? []).forEach((p) => visible.add(String(p.id)));
  }
  return visible;
}

/** Keeps only items whose source page the calling user can view. */
export async function onlyVisible<T extends { evidence: { pageId: string } }>(items: T[]): Promise<T[]> {
  if (!items.length) return items;
  const visible = await visiblePageIds(items.map((i) => i.evidence.pageId));
  return items.filter((i) => visible.has(i.evidence.pageId));
}

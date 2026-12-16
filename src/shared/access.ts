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

export const NOT_EDITOR = 'Only people who can edit the source page can change its decisions';

/** True only when Confluence says the calling user may edit the page; any error or odd answer is a no. */
export async function canEditPage(pageId: string): Promise<boolean> {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}/operations`);
    if (!res.ok) return false;
    const body = (await res.json()) as { operations?: { operation?: string; targetType?: string }[] };
    return Array.isArray(body.operations) && body.operations.some((o) => o?.operation === 'update' && o?.targetType === 'page');
  } catch {
    return false;
  }
}

/** Throws unless the caller can edit every source page. Decisions steer Jira warnings and Rovo answers, so viewing is not enough. */
export async function requireEditable(pageIds: string[]): Promise<void> {
  for (const id of new Set(pageIds)) if (!(await canEditPage(id))) throw new Error(NOT_EDITOR);
}

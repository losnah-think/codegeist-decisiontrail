export interface UiContext {
  moduleKey: string;
  // Forge passes product-specific data here: content.id on a Confluence page action, issue.id/key in a Jira panel.
  extension: Record<string, any>;
  accountId?: string;
  siteUrl?: string;
}

export interface Api {
  context(): Promise<UiContext>;
  invoke<T>(name: string, payload?: Record<string, unknown>): Promise<T>;
  /** Closes the modal this module runs in (Find decisions). */
  close(): Promise<void>;
  /** Opens a site-relative or absolute URL in the host page. */
  navigate(url: string): Promise<void>;
  openTrailGuide(prompt: string): Promise<void>;
  /** Saves macro configuration from the macro's config view and closes it. */
  submitConfig(config: Record<string, unknown>): Promise<void>;
}

// @forge/bridge throws as soon as it loads outside an Atlassian iframe, so it is only imported here.
async function forgeApi(): Promise<Api> {
  const { invoke, rovo, router, view } = await import('@forge/bridge');
  await view.theme.enable();
  return {
    context: () => view.getContext() as Promise<UiContext>,
    invoke: (name, payload) => invoke(name, payload) as Promise<never>,
    close: () => view.close(),
    navigate: (url) => router.navigate(url),
    openTrailGuide: (prompt) => rovo.open({ type: 'forge', agentName: 'Trail Guide', agentKey: 'trail-guide', prompt }),
    submitConfig: (config) => view.submit({ config }) as Promise<void>,
  };
}

// Local preview (npm run dev) swaps in synthetic data; the production bundle never loads the mock.
export const api: Api = import.meta.env.VITE_MOCK === '1' ? (await import('./mock')).mockApi : await forgeApi();

/** Confluence page URL for an evidence pin, relative to the site. */
export const pageUrl = (pageId: string) => `/wiki/pages/viewpage.action?pageId=${encodeURIComponent(pageId)}`;

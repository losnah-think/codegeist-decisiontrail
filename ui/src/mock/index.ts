import type { Api, UiContext } from '../api';
import { extractMocks } from './extract';
import { inboxMocks } from './inbox';
import { issuePanelMocks } from './issuePanel';
import { macroMocks } from './macro';
import { registerMocks } from './register';
import { settingsMocks } from './settings';

export type MockHandler = (payload: Record<string, any>) => unknown;

const handlers: Record<string, MockHandler> = { ...registerMocks, ...extractMocks, ...issuePanelMocks, ...inboxMocks, ...macroMocks, ...settingsMocks };

const MODULES: Record<string, UiContext> = {
  register: { moduleKey: 'dt-register', extension: {}, accountId: 'demo-user' },
  extract: { moduleKey: 'dt-extract', extension: { content: { id: '1006', type: 'page' } }, accountId: 'demo-user' },
  'issue-panel': { moduleKey: 'dt-issue-panel', extension: { issue: { id: '20017', key: 'ORB-17' } }, accountId: 'demo-user' },
  macro: { moduleKey: 'dt-decision-card', extension: { macro: { isConfiguring: false }, config: { decisionId: 'DT-002' } }, accountId: 'demo-user' },
  'macro-config': { moduleKey: 'dt-decision-card', extension: { macro: { isConfiguring: true, isInserting: true } }, accountId: 'demo-user' },
  settings: { moduleKey: 'dt-settings', extension: {}, accountId: 'demo-user' },
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockApi: Api = {
  async context() {
    // ?theme=dark previews the dark tokens Forge applies through view.theme.
    if (new URLSearchParams(location.search).get('theme') === 'dark') document.documentElement.dataset.colorMode = 'dark';
    return MODULES[location.hash.slice(1)] ?? MODULES.register;
  },
  async invoke(name, payload = {}) {
    await wait(new URLSearchParams(location.search).has('slow') ? 1500 : 250);
    if (new URLSearchParams(location.search).get('fail') === name) throw new Error(`Mock failure for ${name}`);
    const handler = handlers[name];
    if (!handler) throw new Error(`No mock for resolver "${name}"`);
    return handler(payload) as never;
  },
  async close() {
    console.info('[mock] modal closed');
  },
  async navigate(url) {
    console.info('[mock] navigate', url);
  },
  async openTrailGuide(prompt) {
    console.info('[mock] open Trail Guide', prompt);
  },
  async submitConfig(config) {
    console.info('[mock] macro config submitted', config);
  },
};

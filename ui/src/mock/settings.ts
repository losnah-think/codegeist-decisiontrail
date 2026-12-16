import type { Settings } from '../types';
import type { MockHandler } from './index';

let saved: Settings = { watchedSpaceKeys: ['ORBIT'], jiraProjectKeys: ['ORB'], conflictThreshold: 0.6, autoDetect: true };
const KNOWN_SPACES = ['ORBIT', 'PLAN', 'TEAM'];

export const settingsMocks: Record<string, MockHandler> = {
  'settings.get': () => ({ canEdit: true, settings: structuredClone(saved) }),
  'settings.save': ({ settings }) => {
    const missing = (settings as Settings).watchedSpaceKeys.filter((k) => !KNOWN_SPACES.includes(k));
    if (missing.length) throw new Error(`Space not found or not visible to you: ${missing.join(', ')}`);
    saved = structuredClone(settings as Settings);
    return structuredClone(saved);
  },
};

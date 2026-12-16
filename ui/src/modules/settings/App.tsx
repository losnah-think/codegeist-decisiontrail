import { useEffect, useId, useRef, useState } from 'react';
import { api, type UiContext } from '../../api';
import { Empty, ErrorState, Loading, errorText, type Load } from '../../components';
import type { Settings } from '../../types';
import './settings.css';

type View = { canEdit: false } | { canEdit: true; settings: Settings };
type Status = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string };

const MAX_KEYS = 20;
const SPACE_KEY = /^[A-Z0-9]{1,255}$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9]{1,9}$/;

export default function App(_props: { ctx: UiContext }) {
  const [load, setLoad] = useState<Load<View>>({ state: 'loading' });
  const fetchSettings = () => {
    setLoad({ state: 'loading' });
    api
      .invoke<View>('settings.get')
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((e) => setLoad({ state: 'error', message: errorText(e) }));
  };
  useEffect(fetchSettings, []);

  if (load.state === 'loading') return <Loading label="Loading settings" />;
  if (load.state === 'error') return <ErrorState message={load.message} onRetry={fetchSettings} />;
  if (!load.data.canEdit) return <Empty title="Only Confluence administrators can change DecisionTrail settings." />;
  return <SettingsForm initial={load.data.settings} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const saving = status.kind === 'saving';
  const percent = Math.round(draft.conflictThreshold * 100);
  const ids = { auto: useId(), threshold: useId(), thresholdHelp: useId() };

  const edit = (patch: Partial<Settings>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setStatus((st) => (st.kind === 'saving' ? st : { kind: 'idle' }));
  };

  const save = async () => {
    setStatus({ kind: 'saving' });
    try {
      const result = await api.invoke<Settings>('settings.save', { settings: draft });
      setSaved(result);
      setDraft(result);
      setStatus({ kind: 'saved' });
    } catch (e) {
      setStatus({ kind: 'error', message: errorText(e) });
    }
  };

  return (
    <main className="dt-settings">
      <h1>DecisionTrail settings</h1>

      <section className="dt-card dt-settings__section" aria-labelledby="dt-auto-heading">
        <h2 id="dt-auto-heading">Automatic detection</h2>
        <div className="dt-settings__switch-row">
          <input
            id={ids.auto}
            type="checkbox"
            role="switch"
            className="dt-switch"
            checked={draft.autoDetect}
            onChange={(e) => edit({ autoDetect: e.target.checked })}
          />
          <label htmlFor={ids.auto}>Scan new and edited pages in watched spaces</label>
          <span className="dt-settings__state" aria-hidden="true">
            {draft.autoDetect ? 'On' : 'Off'}
          </span>
        </div>
        <KeyList
          title="Watched spaces"
          inputLabel="Add a space key"
          addLabel="Add space"
          keys={draft.watchedSpaceKeys}
          pattern={SPACE_KEY}
          formatHint="Space keys use letters and numbers only, like ORBIT."
          emptyText="No spaces yet. Automatic detection scans nothing until you add one."
          onChange={(watchedSpaceKeys) => edit({ watchedSpaceKeys })}
        />
        <p className="dt-settings__note">Only pages in these spaces are sent to Forge LLM.</p>
      </section>

      <section className="dt-card dt-settings__section" aria-labelledby="dt-jira-heading">
        <h2 id="dt-jira-heading">Jira conflict checks</h2>
        <KeyList
          title="Jira projects"
          inputLabel="Add a project key"
          addLabel="Add project"
          keys={draft.jiraProjectKeys}
          pattern={PROJECT_KEY}
          formatHint="Project keys start with a letter and have 2 to 10 letters or numbers, like ORB."
          emptyText="No projects listed, so every Jira project is checked."
          onChange={(jiraProjectKeys) => edit({ jiraProjectKeys })}
        />
        <div className="dt-settings__field">
          <div className="dt-settings__range-head">
            <label className="dt-settings__label" htmlFor={ids.threshold}>
              Warning threshold
            </label>
            <output htmlFor={ids.threshold} className="dt-settings__percent">
              {percent}%
            </output>
          </div>
          <input
            id={ids.threshold}
            type="range"
            className="dt-range"
            min={30}
            max={95}
            step={5}
            value={percent}
            aria-valuetext={`${percent}%`}
            aria-describedby={ids.thresholdHelp}
            onChange={(e) => edit({ conflictThreshold: Number(e.target.value) / 100 })}
          />
          <p id={ids.thresholdHelp} className="dt-settings__note">
            Lower values show more warnings, including less certain ones.
          </p>
        </div>
      </section>

      <div className="dt-settings__actions">
        <button type="button" className="dt-btn dt-btn--primary" onClick={save} disabled={!dirty || saving} aria-busy={saving}>
          {saving ? 'Saving...' : 'Save settings'}
        </button>
        <p role="status" className="dt-settings__status">
          {status.kind === 'saved' && !dirty ? 'Settings saved' : dirty && !saving ? 'You have unsaved changes.' : ''}
        </p>
      </div>
      {status.kind === 'error' && (
        <p role="alert" className="dt-settings__error">
          {status.message}
        </p>
      )}
    </main>
  );
}

function KeyList(props: {
  title: string;
  inputLabel: string;
  addLabel: string;
  keys: string[];
  pattern: RegExp;
  formatHint: string;
  emptyText: string;
  onChange: (keys: string[]) => void;
}) {
  const { title, inputLabel, addLabel, keys, pattern, formatHint, emptyText, onChange } = props;
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  const add = () => {
    const key = text.trim().toUpperCase();
    if (!key) return;
    if (!pattern.test(key)) return setError(formatHint);
    if (keys.includes(key)) return setError(`${key} is already in the list.`);
    if (keys.length >= MAX_KEYS) return setError(`You can add up to ${MAX_KEYS} keys.`);
    onChange([...keys, key]);
    setText('');
    setError('');
  };

  return (
    <div className="dt-settings__field">
      <h3>{title}</h3>
      {keys.length ? (
        <ul className="dt-settings__keys">
          {keys.map((k) => (
            <li key={k} className="dt-settings__key">
              <span>{k}</span>
              <button
                type="button"
                aria-label={`Remove ${k}`}
                onClick={() => {
                  onChange(keys.filter((x) => x !== k));
                  // The pressed button disappears, so keep keyboard users in this list instead of dropping focus to the page.
                  inputRef.current?.focus();
                }}
              >
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dt-settings__note">{emptyText}</p>
      )}
      <label className="dt-settings__label" htmlFor={inputId}>
        {inputLabel}
      </label>
      <div className="dt-settings__add">
        <input
          id={inputId}
          ref={inputRef}
          className="dt-input"
          value={text}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="dt-btn dt-btn--secondary" aria-label={addLabel} onClick={add}>
          Add
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="dt-settings__error">
          {error}
        </p>
      )}
    </div>
  );
}

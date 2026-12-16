import { createRoot } from 'react-dom/client';
import { api, type UiContext } from './api';
import ExtractApp from './modules/extract/App';
import IssuePanelApp from './modules/issue-panel/App';
import MacroApp from './modules/macro/App';
import RegisterApp from './modules/register/App';
import SettingsApp from './modules/settings/App';
import './theme/tokens.css';
import './theme/base.css';

const MODULES: Record<string, (props: { ctx: UiContext }) => React.JSX.Element> = {
  'dt-register': RegisterApp,
  'dt-extract': ExtractApp,
  'dt-issue-panel': IssuePanelApp,
  'dt-decision-card': MacroApp,
  'dt-settings': SettingsApp,
};

const ctx = await api.context();
const App = MODULES[ctx.moduleKey];
createRoot(document.getElementById('root')!).render(App ? <App ctx={ctx} /> : <p>Unknown module {ctx.moduleKey}</p>);

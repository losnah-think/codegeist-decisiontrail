import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('../../api', () => ({ api: { invoke: (...a: unknown[]) => invoke(...a) } }));

const { default: App } = await import('./App');
const ctx = { moduleKey: 'dt-settings', extension: {} };
const settings = { watchedSpaceKeys: ['ORBIT'], jiraProjectKeys: ['ORB'], conflictThreshold: 0.6, autoDetect: true };

beforeEach(() => {
  invoke.mockReset();
  invoke.mockImplementation(async (name: string, payload: { settings: object }) => {
    if (name === 'settings.get') return { canEdit: true, settings };
    if (name === 'settings.save') return payload.settings;
  });
});

describe('settings', () => {
  it('shows the admin-only message to non-admins', async () => {
    invoke.mockResolvedValue({ canEdit: false });
    render(<App ctx={ctx} />);
    expect(await screen.findByRole('heading', { name: 'Only Confluence administrators can change DecisionTrail settings.' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull();
  });

  it('lets an admin add a space and save', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const save = (await screen.findByRole('button', { name: 'Save settings' })) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.getByRole('switch', { name: 'Scan new and edited pages in watched spaces' })).toBeTruthy();

    await user.type(screen.getByLabelText('Add a space key'), 'pl-an{Enter}');
    expect(screen.getByRole('alert').textContent).toContain('letters and numbers only');
    await user.clear(screen.getByLabelText('Add a space key'));
    await user.type(screen.getByLabelText('Add a space key'), 'plan');
    await user.click(screen.getByRole('button', { name: 'Add space' }));
    expect(screen.getByRole('button', { name: 'Remove PLAN' })).toBeTruthy();
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();

    await user.click(save);
    expect(invoke).toHaveBeenLastCalledWith('settings.save', { settings: { ...settings, watchedSpaceKeys: ['ORBIT', 'PLAN'] } });
    expect(await screen.findByText('Settings saved')).toBeTruthy();
    expect(save.disabled).toBe(true);
  });

  it('shows the server validation message when saving fails', async () => {
    const user = userEvent.setup();
    invoke.mockImplementation(async (name: string) => {
      if (name === 'settings.get') return { canEdit: true, settings };
      throw new Error('Space not found or not visible to you: GHOST');
    });
    render(<App ctx={ctx} />);
    await user.type(await screen.findByLabelText('Add a space key'), 'ghost{Enter}');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Space not found or not visible to you: GHOST');
    await user.click(screen.getByRole('button', { name: 'Remove GHOST' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Add a space key'));
  });

  it('removes a project and says every project is checked', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await user.click(await screen.findByRole('button', { name: 'Remove ORB' }));
    expect(screen.getByText('No projects listed, so every Jira project is checked.')).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();
  });
});

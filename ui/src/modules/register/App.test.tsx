import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureDecisions } from '../../mock/fixtures';

const invoke = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), navigate: vi.fn(), openTrailGuide: vi.fn() },
  pageUrl: (id: string) => `/p/${id}`,
}));

const count = vi.fn();
vi.mock('../inbox/Inbox', () => ({ default: () => <p>Inbox panel</p>, inboxCount: () => count() }));

const { default: App } = await import('./App');
const ctx = { moduleKey: 'dt-register', extension: {} };

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(structuredClone(fixtureDecisions));
  count.mockReset();
  count.mockResolvedValue(0);
});

const trailOf = () => within(screen.getByRole('navigation', { name: 'Decision trail' }));

describe('register page', () => {
  it('lists decisions newest first with filter counts', async () => {
    render(<App ctx={ctx} />);
    const trail = await screen.findByRole('navigation', { name: 'Decision trail' });
    const ids = within(trail).getAllByRole('button').map((b) => b.textContent!.slice(0, 6));
    expect(ids).toEqual(['DT-005', 'DT-004', 'DT-003', 'DT-002', 'DT-001']);
    expect(screen.getByRole('button', { name: 'Accepted (3)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All (5)' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('filters by status and search, and clears', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(screen.getByRole('button', { name: 'Proposed (1)' }));
    const trail = screen.getByRole('navigation', { name: 'Decision trail' });
    expect(within(trail).getAllByRole('button')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'All (5)' }));
    await user.type(screen.getByLabelText('Search decisions'), 'webhooks');
    expect(within(screen.getByRole('navigation', { name: 'Decision trail' })).getAllByRole('button')).toHaveLength(1);
    await user.type(screen.getByLabelText('Search decisions'), ' nothing');
    expect(screen.getByText('No decisions match')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(within(screen.getByRole('navigation', { name: 'Decision trail' })).getAllByRole('button')).toHaveLength(5);
  });

  it('shows the evidence quote of the selected decision', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const trail = await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(within(trail).getByRole('button', { name: /DT-001/ }));
    expect(screen.getByText(/We will keep every order and payment record in PostgreSQL/)).toBeTruthy();
    expect(screen.getByText('Considered and set aside')).toBeTruthy();
  });

  it('follows a supersede chain button', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const trail = await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(within(trail).getByRole('button', { name: /DT-004/ }));
    await user.click(screen.getByRole('button', { name: 'Replaces DT-002' }));
    expect(screen.getByRole('heading', { name: 'REST for public APIs' })).toBeTruthy();
  });

  it('changes status through the resolver', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const accept = await screen.findByRole('button', { name: 'Accept' });
    invoke.mockResolvedValueOnce({ ...fixtureDecisions[4], status: 'Accepted' });
    await user.click(accept);
    expect(invoke).toHaveBeenCalledWith('register.setStatus', { id: 'DT-005', status: 'Accepted' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Accepted (4)' })).toBeTruthy());
  });

  it('shows the empty state', async () => {
    invoke.mockResolvedValue([]);
    render(<App ctx={ctx} />);
    expect(await screen.findByText('No footprints yet')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/Find decisions/)).toBeTruthy();
    expect(screen.getByText(/Review what DecisionTrail found in the Inbox tab/)).toBeTruthy();
  });

  it('shows an error with retry', async () => {
    invoke.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    expect(await screen.findByText('boom')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('navigation', { name: 'Decision trail' })).toBeTruthy();
  });

  it('switches tabs with the arrow keys and shows the inbox count', async () => {
    count.mockResolvedValue(3);
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const inbox = await screen.findByRole('tab', { name: 'Inbox (3)' });
    const decisions = screen.getByRole('tab', { name: 'Decisions' });
    expect(decisions.getAttribute('aria-selected')).toBe('true');
    decisions.focus();
    await user.keyboard('{ArrowRight}');
    expect(inbox.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(inbox);
    expect(screen.getByText('Inbox panel')).toBeTruthy();
    expect(screen.getByRole('tabpanel', { name: 'Inbox (3)' })).toBeTruthy();
    await user.keyboard('{ArrowRight}');
    expect(decisions.getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{End}');
    expect(inbox.getAttribute('aria-selected')).toBe('true');
  });

  it('hides the inbox number when nothing waits', async () => {
    render(<App ctx={ctx} />);
    expect(await screen.findByRole('tab', { name: 'Inbox' })).toBeTruthy();
  });

  it('filters by topic together with status and sorts', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    const chip = screen.getByRole('button', { name: 'Topic partners, 2' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(trailOf().getAllByRole('button').map((b) => b.textContent!.slice(0, 6))).toEqual(['DT-004', 'DT-002']);
    await user.click(screen.getByRole('button', { name: 'Superseded (1)' }));
    expect(trailOf().getAllByRole('button').map((b) => b.textContent!.slice(0, 6))).toEqual(['DT-002']);
    await user.click(chip);
    await user.click(screen.getByRole('button', { name: 'All (5)' }));
    await user.selectOptions(screen.getByLabelText('Sort by'), 'Decision id');
    expect(trailOf().getAllByRole('button').map((b) => b.textContent!.slice(0, 6))).toEqual(['DT-001', 'DT-002', 'DT-003', 'DT-004', 'DT-005']);
  });

  it('edits a decision through register.update and shows validation first', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(trailOf().getByRole('button', { name: /DT-003/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const title = screen.getByLabelText('Title');
    await user.clear(title);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a value.')).toBeTruthy();
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(invoke).not.toHaveBeenCalledWith('register.update', expect.anything());

    await user.type(title, 'Retry twice');
    await user.clear(screen.getByLabelText(/^Topics/));
    await user.type(screen.getByLabelText(/^Topics/), 'Payments, retries, payments');
    await user.click(screen.getByRole('button', { name: 'Add an alternative' }));
    await user.type(screen.getByLabelText('Option 2'), 'Never retry');
    invoke.mockResolvedValueOnce({ ...fixtureDecisions[2], title: 'Retry twice' });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const call = invoke.mock.calls.find((c) => c[0] === 'register.update')!;
    expect(call[1].id).toBe('DT-003');
    expect(call[1].fields).toMatchObject({ title: 'Retry twice', topics: ['payments', 'retries'] });
    expect(call[1].fields.alternatives.at(-1)).toEqual({ option: 'Never retry', whyNot: '' });
    expect(await screen.findByRole('heading', { name: 'Retry twice' })).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('shows a save error and keeps the form', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    invoke.mockRejectedValueOnce(new Error('Decision not found'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Decision not found');
    expect(screen.getByRole('form', { name: 'Edit DT-005' })).toBeTruthy();
  });

  it('makes Superseded and Rejected decisions read-only', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(trailOf().getByRole('button', { name: /DT-002/ }));
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByText(/Superseded decisions are read-only/)).toBeTruthy();
  });

  it('replaces a decision through the dialog and selects the new one', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(trailOf().getByRole('button', { name: /DT-001/ }));
    const opener = screen.getByRole('button', { name: 'Replace with…' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Replace DT-001' });
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Search accepted decisions'));
    expect(within(dialog).queryByLabelText(/DT-001/)).toBeNull();
    await user.type(within(dialog).getByLabelText('Search accepted decisions'), 'retry');
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    const confirmBtn = within(dialog).getByRole('button', { name: 'Replace decision' });
    expect(confirmBtn).toHaveProperty('disabled', true);
    await user.click(within(dialog).getByRole('radio'));
    expect(within(dialog).getByText('DT-001 will be marked Superseded and replaced by DT-003')).toBeTruthy();

    // Focus stays inside the dialog.
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);

    const old = { ...fixtureDecisions[0], status: 'Superseded', supersededBy: 'DT-003' };
    const next = { ...fixtureDecisions[2], supersedes: 'DT-001' };
    invoke.mockResolvedValueOnce({ old, next });
    await user.click(confirmBtn);
    expect(invoke).toHaveBeenCalledWith('register.supersede', { id: 'DT-001', byId: 'DT-003' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Retry card payments at most twice' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Replaces DT-001' })).toBeTruthy();
  });

  it('closes the replace dialog with Escape and returns focus', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(trailOf().getByRole('button', { name: /DT-001/ }));
    const opener = screen.getByRole('button', { name: 'Replace with…' });
    await user.click(opener);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('opens linked Jira work items by key', async () => {
    const { api } = await import('../../api');
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await screen.findByRole('navigation', { name: 'Decision trail' });
    await user.click(trailOf().getByRole('button', { name: /DT-003/ }));
    await user.click(screen.getByRole('button', { name: 'ORB-12' }));
    expect(api.navigate).toHaveBeenCalledWith('/browse/ORB-12');
  });
});

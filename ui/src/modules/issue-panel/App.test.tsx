import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { issuePanelMocks, resetIssuePanelMock } from '../../mock/issuePanel';

const invoke = vi.fn();
const openTrailGuide = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), navigate: vi.fn(), openTrailGuide: (...a: unknown[]) => openTrailGuide(...a) },
  pageUrl: (id: string) => `/p/${id}`,
}));

const { default: App } = await import('./App');
const ctx = { moduleKey: 'dt-issue-panel', extension: { issue: { id: '20017', key: 'ORB-17' } } };
const mock = (name: string, payload = {}) => issuePanelMocks[name](payload) as Record<string, any>;

beforeEach(() => {
  resetIssuePanelMock();
  invoke.mockReset();
  openTrailGuide.mockReset();
  invoke.mockImplementation(async (name: string, payload: object) => mock(name, payload));
});

describe('issue panel', () => {
  it('shows the clash above threshold and tucks low matches away', async () => {
    render(<App ctx={ctx} />);
    expect(await screen.findByRole('heading', { name: 'PostgreSQL for all order data' })).toBeTruthy();
    expect(screen.getByText('Checked against 3 accepted decisions')).toBeTruthy();
    expect(screen.getByText('Conflicts with DT-001')).toBeTruthy();
    expect(screen.getByText('86% match')).toBeTruthy();
    expect(screen.getByText('“move order storage to MongoDB”')).toBeTruthy();
    expect(screen.getByText('Possibly related (1)')).toBeTruthy();
    expect(screen.queryByText('Conflicts with DT-003')).toBeNull();
  });

  it('asks what should change, sends the note and opens Trail Guide', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await user.click(await screen.findByRole('button', { name: 'Propose a change' }));
    expect(invoke).not.toHaveBeenCalledWith('conflict.respond', expect.anything());
    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await user.type(screen.getByLabelText('What should change and why?'), 'Keep orders in PostgreSQL');
    await user.click(send);
    expect(invoke).toHaveBeenCalledWith('conflict.respond', { decisionId: 'DT-001', outcome: 'Change proposed', note: 'Keep orders in PostgreSQL' });
    expect(openTrailGuide).toHaveBeenCalledOnce();
    const prompt = openTrailGuide.mock.calls[0][0] as string;
    expect(prompt).toContain('DT-001');
    expect(prompt).toContain('ORB-17');
    expect(prompt).toContain('Keep orders in PostgreSQL');
    await screen.findByText(/Change proposed on/);
    expect(screen.getByRole('status').textContent).toContain('Keep orders in PostgreSQL');
  });

  it('cancels the proposal and returns to the two actions', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await user.click(await screen.findByRole('button', { name: 'Propose a change' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeTruthy();
    expect(screen.queryByLabelText('What should change and why?')).toBeNull();
  });

  it('acknowledges in one click', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await user.click(await screen.findByRole('button', { name: 'Acknowledge' }));
    expect(invoke).toHaveBeenCalledWith('conflict.respond', { decisionId: 'DT-001', outcome: 'Acknowledged' });
    expect(openTrailGuide).not.toHaveBeenCalled();
    expect(await screen.findByText(/Acknowledged on/)).toBeTruthy();
  });

  it('shows the recorded outcome on reopen and lets the user change the answer', async () => {
    const user = userEvent.setup();
    const panel = mock('conflict.getReport');
    panel.responses = { 'DT-001': { outcome: 'Change proposed', at: '2026-12-01T10:00:00.000Z', note: 'Use a managed Mongo tier' } };
    invoke.mockResolvedValue(panel);
    render(<App ctx={ctx} />);
    await screen.findByText(/Change proposed on/);
    expect(screen.getByRole('status').textContent).toContain('Use a managed Mongo tier');
    await user.click(screen.getByRole('button', { name: 'Change answer' }));
    expect(screen.getByRole('button', { name: 'Propose a change' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Keep current answer' }));
    expect(screen.getByText(/Change proposed on/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
  });

  it('says conflict checks are off for a project that is not listed', async () => {
    invoke.mockResolvedValue({ disabled: true, projectKey: 'ORB' });
    render(<App ctx={ctx} />);
    expect(await screen.findByText('Conflict checks are off for ORB. An admin can turn them on in DecisionTrail settings.')).toBeTruthy();
  });

  it('shows the empty state when no decision is accepted', async () => {
    invoke.mockResolvedValue({ ...mock('conflict.getReport'), checkedDecisions: 0 });
    render(<App ctx={ctx} />);
    expect(await screen.findByRole('heading', { name: 'No accepted decisions yet' })).toBeTruthy();
  });

  it('says the work is on the trail when nothing clears the threshold', async () => {
    const panel = mock('conflict.getReport');
    panel.report.findings = [];
    invoke.mockResolvedValue(panel);
    render(<App ctx={ctx} />);
    expect(await screen.findByRole('heading', { name: 'On the trail' })).toBeTruthy();
  });

  it('shows the error and retries', async () => {
    const user = userEvent.setup();
    invoke.mockRejectedValueOnce(new Error('Work item could not be read (403)'));
    render(<App ctx={ctx} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Work item could not be read (403)');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Conflicts with DT-001')).toBeTruthy();
  });
});

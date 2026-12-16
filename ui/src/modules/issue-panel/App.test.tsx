import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { issuePanelMocks } from '../../mock/issuePanel';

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

  it('proposes a change, records it and opens Trail Guide', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    await user.click(await screen.findByRole('button', { name: 'Propose a change' }));
    expect(invoke).toHaveBeenCalledWith('conflict.respond', { decisionId: 'DT-001', outcome: 'Change proposed' });
    expect(openTrailGuide).toHaveBeenCalledWith('Draft a proposal to change DT-001 for ORB-17');
    expect((await screen.findByRole('status')).textContent).toContain('Change proposed');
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

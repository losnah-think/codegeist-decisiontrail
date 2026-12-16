import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureDecisions } from '../../mock/fixtures';

const invoke = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), navigate: vi.fn(), openTrailGuide: vi.fn() },
  pageUrl: (id: string) => `/p/${id}`,
}));

const { default: App } = await import('./App');
const ctx = { moduleKey: 'dt-register', extension: {} };

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(structuredClone(fixtureDecisions));
});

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
    expect(screen.getByText(/Find decisions/)).toBeTruthy();
  });

  it('shows an error with retry', async () => {
    invoke.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    expect(await screen.findByText('boom')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('navigation', { name: 'Decision trail' })).toBeTruthy();
  });
});

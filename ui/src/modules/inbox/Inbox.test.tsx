import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
const navigate = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), navigate: (u: string) => navigate(u) },
  pageUrl: (id: string) => `/p/${id}`,
}));

const { default: Inbox, inboxCount } = await import('./Inbox');

// Fresh mock module per test: the inbox mock keeps its list in memory.
const freshMocks = async () => {
  vi.resetModules();
  return (await import('../../mock/inbox')).inboxMocks;
};

beforeEach(async () => {
  invoke.mockReset();
  navigate.mockReset();
  const mocks = await freshMocks();
  invoke.mockImplementation(async (name: string, payload?: Record<string, unknown>) => mocks[name](payload ?? {}));
});

describe('inbox', () => {
  it('says the inbox is clear once every candidate is dismissed', async () => {
    const user = userEvent.setup();
    render(<Inbox />);
    await screen.findAllByRole('article');
    expect(screen.queryByText(/Inbox is clear/)).toBeNull();
    for (let i = 0; i < 3; i++) await user.click((await screen.findAllByRole('button', { name: 'Dismiss' }))[0]);
    expect(await screen.findByText(/Inbox is clear/)).toBeTruthy();
  });

  it('groups candidates by page and accepts an edited one', async () => {
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<Inbox onChanged={onChanged} />);
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(3);
    expect(screen.getByRole('heading', { level: 2, name: 'Release retro, 8 Dec' })).toBeTruthy();

    await user.click(within(screen.getByRole('heading', { level: 2, name: 'Checkout sync, 15 Dec' })).getByRole('button'));
    expect(navigate).toHaveBeenCalledWith('/p/1006');

    const first = cards[0];
    expect(within(first).getByText(/retrying queue, not inline/)).toBeTruthy();
    await user.click(within(first).getByText('Edit before saving'));
    const title = within(first).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Queue partner webhooks');
    await user.click(within(first).getByRole('button', { name: 'Accept' }));

    expect(invoke).toHaveBeenLastCalledWith(
      'inbox.accept',
      expect.objectContaining({
        pageId: '1006',
        quote: 'Send order status webhooks from a retrying queue, not inline from checkout.',
        status: 'Accepted',
        candidate: expect.objectContaining({ title: 'Queue partner webhooks' }),
      }),
    );
    const saved = await screen.findByText(/Saved as/);
    expect(saved.textContent).toContain('DT-006');
    expect(saved.textContent).toContain('Queue partner webhooks');
    expect(document.activeElement).toBe(saved);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('dismisses a candidate and tells the register', async () => {
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<Inbox onChanged={onChanged} />);
    const cards = await screen.findAllByRole('article');
    await user.click(within(cards[2]).getByRole('button', { name: 'Dismiss' }));
    expect(invoke).toHaveBeenLastCalledWith('inbox.dismiss', { pageId: '1005', quote: 'No checkout deploys after noon on Fridays.' });
    expect(await screen.findByText(/Dismissed: Freeze checkout deploys/)).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
    expect(await inboxCount()).toBe(2);
  });

  it('shows the empty state', async () => {
    invoke.mockResolvedValueOnce([]);
    render(<Inbox />);
    expect(await screen.findByText('Nothing waiting')).toBeTruthy();
    expect(screen.getByText(/scanned when they are published/)).toBeTruthy();
  });

  it('shows an error with retry, and a zero count when the count fails', async () => {
    invoke.mockRejectedValueOnce(new Error('Page access check failed (503)'));
    const user = userEvent.setup();
    render(<Inbox />);
    expect(await screen.findByText('Page access check failed (503)')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('article')).toHaveLength(3);
    invoke.mockRejectedValueOnce(new Error('down'));
    expect(await inboxCount()).toBe(0);
  });
});

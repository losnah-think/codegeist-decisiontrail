import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractMocks } from '../../mock/extract';

const invoke = vi.fn();
const close = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), close: () => close(), navigate: vi.fn() },
  pageUrl: (id: string) => `/p/${id}`,
}));

const { default: App } = await import('./App');
const ctx = { moduleKey: 'dt-extract', extension: { content: { id: '1006' } } };

beforeEach(() => {
  invoke.mockReset();
  close.mockReset();
  invoke.mockImplementation(async (name: string, payload?: Record<string, unknown>) => extractMocks[name](payload ?? {}));
});

describe('find decisions modal', () => {
  it('renders candidates and saves an edited one as accepted, replacing the old decision', async () => {
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(3);
    const second = cards[1];
    expect(within(second).getByText(/Orders older than 18 months move out of PostgreSQL/)).toBeTruthy();

    const title = within(second).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Archive old orders');
    await user.click(within(second).getByLabelText(/Replace DT-001/));
    expect((within(second).getByRole('button', { name: 'Save as proposed' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(second).getByRole('button', { name: 'Save as accepted' }));

    expect(invoke).toHaveBeenLastCalledWith(
      'extract.confirm',
      expect.objectContaining({ status: 'Accepted', supersedes: 'DT-001', candidate: expect.objectContaining({ title: 'Archive old orders' }) }),
    );
    const saved = await screen.findByText(/Saved as/);
    expect(saved.textContent).toContain('DT-006');
    expect(saved.textContent).toContain('replacing DT-001');
    expect(document.activeElement).toBe(saved);
    expect(screen.queryAllByLabelText('Title')).toHaveLength(2);
  });

  it('shows the empty state and closes', async () => {
    invoke.mockResolvedValueOnce({ pageId: '1', pageTitle: 'Notes', blockCount: 3, candidates: [] });
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    expect(await screen.findByText('No decisions found on this page')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalled();
  });

  it('shows an error with retry', async () => {
    invoke.mockRejectedValueOnce(new Error('Could not read this page (404)'));
    const user = userEvent.setup();
    render(<App ctx={ctx} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Could not read this page (404)');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('article')).toHaveLength(3);
  });
});

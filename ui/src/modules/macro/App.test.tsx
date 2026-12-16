import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { macroMocks } from '../../mock/macro';

const invoke = vi.fn();
const submitConfig = vi.fn();
const close = vi.fn();
vi.mock('../../api', () => ({
  api: { invoke: (...a: unknown[]) => invoke(...a), submitConfig: (...a: unknown[]) => submitConfig(...a), close: () => close(), navigate: vi.fn() },
  pageUrl: (id: string) => `/p/${id}`,
}));

const { default: App } = await import('./App');
const card = (config?: object) => ({ moduleKey: 'dt-decision-card', extension: { macro: { isConfiguring: false }, config } });
const configuring = (config?: object) => ({ moduleKey: 'dt-decision-card', extension: { macro: { isConfiguring: true }, config } });

beforeEach(() => {
  invoke.mockReset();
  submitConfig.mockReset();
  close.mockReset();
  invoke.mockImplementation(async (name: string, payload: object) => macroMocks[name](payload));
});

describe('macro config mode', () => {
  it('submits the chosen decision id', async () => {
    const user = userEvent.setup();
    render(<App ctx={configuring()} />);
    expect(screen.getByRole('heading', { name: 'Choose a decision' })).toBeTruthy();
    const insert = screen.getByRole('button', { name: 'Insert card' }) as HTMLButtonElement;
    expect(insert.disabled).toBe(true);
    await user.click(await screen.findByRole('button', { name: /DT-003/ }));
    expect(screen.getByRole('button', { name: /DT-003/ }).getAttribute('aria-pressed')).toBe('true');
    await user.click(insert);
    expect(submitConfig).toHaveBeenCalledWith({ decisionId: 'DT-003' });
  });

  it('filters by the search text, pre-selects the current choice and cancels', async () => {
    const user = userEvent.setup();
    render(<App ctx={configuring({ decisionId: 'DT-001' })} />);
    expect((screen.getByRole('button', { name: 'Insert card' }) as HTMLButtonElement).disabled).toBe(false);
    await user.type(screen.getByLabelText('Search decisions'), 'retry');
    await screen.findByRole('button', { name: /DT-003/ });
    expect(screen.queryByRole('button', { name: /DT-001/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(close).toHaveBeenCalled();
  });
});

describe('macro card mode', () => {
  it('shows the replaced notice, title, statement, evidence and the collapsible rationale', async () => {
    render(<App ctx={card({ decisionId: 'DT-002' })} />);
    expect(await screen.findByRole('heading', { name: 'REST for public APIs' })).toBeTruthy();
    expect(screen.getByText('Replaced by DT-004: REST plus webhooks for partners')).toBeTruthy();
    expect(screen.getByText('Public partner APIs stay REST with OpenAPI specs.')).toBeTruthy();
    expect(screen.getByText('Why').closest('details')).toBeTruthy();
    expect(screen.getByText(/Partner API sync/)).toBeTruthy();
  });

  it('says the decision was replaced when the replacement is hidden', async () => {
    invoke.mockResolvedValue({ ...(macroMocks['macro.get']({ decisionId: 'DT-002' }) as object), replacedBy: undefined });
    render(<App ctx={card({ decisionId: 'DT-002' })} />);
    expect(await screen.findByText('This decision was replaced')).toBeTruthy();
  });

  it('asks to pick a decision when not configured', () => {
    render(<App ctx={card()} />);
    expect(screen.getByRole('heading', { name: 'Choose a decision to show' })).toBeTruthy();
    expect(screen.getByText('Edit the macro to pick one')).toBeTruthy();
  });

  it('shows one unavailable state for missing or hidden decisions', async () => {
    render(<App ctx={card({ decisionId: 'DT-404' })} />);
    expect(await screen.findByRole('heading', { name: 'This decision is not available' })).toBeTruthy();
  });

  it('shows other failures as an error with retry', async () => {
    invoke.mockRejectedValue(new Error('boom'));
    render(<App ctx={card({ decisionId: 'DT-001' })} />);
    expect(await screen.findByText('boom')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

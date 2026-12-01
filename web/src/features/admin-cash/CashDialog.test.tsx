import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyPage } from '../../test/history';

const customer = { id: 'c9', fullName: 'Mehmet Kaya', email: 'm@ft.local', phoneNumber: '+905551234567', accountCount: 1, createdAt: '2026-11-01T09:00:00Z' };
const tl = account({ id: 'a1', customerId: 'c9', name: 'Vadesiz TL', balance: 100 });
const passive = account({ id: 'a2', customerId: 'c9', name: 'Eski hesap', accountNumber: '1000200030000917', status: 'Passive' });

function result(overrides: object = {}) {
  return {
    transactionId: 't1',
    transactionNumber: 'FT20261201AAAA0002',
    type: 'Withdrawal',
    status: 'Completed',
    amount: 500,
    currency: 'TRY',
    failureReason: null,
    createdAt: '2026-12-01T09:00:00Z',
    completedAt: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

describe('CashDialog', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let withdrawal: Parameters<typeof routeFetch>[0][string];
  let customerAccounts: unknown[];

  const posts = () => fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
  const keyOf = (call: unknown[]) => new Headers((call[1] as RequestInit).headers).get('Idempotency-Key');

  beforeEach(() => {
    customerAccounts = [tl, passive];
    withdrawal = json({ status: 422, code: 'businessRule', title: 'x', data: result({ status: 'Failed', failureReason: 'InsufficientFunds', completedAt: null }) }, 422);
    fetchMock = vi.fn((input: string, init?: RequestInit) =>
      routeFetch({
        'GET /api/transactions': json({ data: historyPage([]) }),
        'GET /api/customers': json({ data: { items: [customer], page: 1, pageSize: 10, totalCount: 1 } }),
        'GET /api/customers/c9/accounts': json({ data: customerAccounts }),
        'POST /api/transactions/withdrawals': withdrawal,
        'POST /api/transactions/deposits': json({ data: result({ type: 'Deposit' }) }, 201),
      })(input, init),
    );
    vi.stubGlobal('fetch', fetchMock);
    signIn('Admin');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  async function fillForm(mode: 'Para yatır' | 'Para çek', amount: string) {
    const user = userEvent.setup();
    renderApp('/yonetim/islemler');
    await user.click(await screen.findByRole('button', { name: 'Para yatır / çek' }));
    const dialog = await screen.findByRole('dialog', { name: 'Para yatır / çek' });
    await user.click(within(dialog).getByRole('button', { name: mode }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Müşteri' }));
    await user.click(await screen.findByRole('option', { name: /Mehmet Kaya/ }));
    const accountBox = within(dialog).getByRole('combobox', { name: 'Hesap' });
    await waitFor(() => expect(accountBox).toBeEnabled());
    await user.click(accountBox);
    // Only the active account is offered.
    expect(screen.queryByRole('option', { name: /Eski hesap/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Vadesiz TL/ }));
    await user.type(within(dialog).getByLabelText('Tutar'), amount);
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    return user;
  }

  it('CashDialog_Opens_AsksForCustomerAndShowsAccountStepDisabled', async () => {
    const user = userEvent.setup();
    renderApp('/yonetim/islemler');
    await user.click(await screen.findByRole('button', { name: 'Para yatır / çek' }));
    const dialog = await screen.findByRole('dialog', { name: 'Para yatır / çek' });

    expect(within(dialog).getByRole('combobox', { name: 'Müşteri' })).toHaveAttribute('placeholder', 'Müşteri seçin');
    expect(dialog).not.toHaveTextContent('Tüm sistem');
    const accountBox = within(dialog).getByRole('combobox', { name: 'Hesap' });
    expect(accountBox).toBeDisabled();
    expect(accountBox).toHaveTextContent('Önce müşteri seçin');
    expect(within(dialog).getByLabelText('Tutar')).not.toHaveAttribute('placeholder');
  });

  it('CashDialog_Withdraw422_ShowsInsufficientFunds', async () => {
    const user = await fillForm('Para çek', '500');
    const confirm = await screen.findByRole('alertdialog', { name: 'Para çekmeyi onaylayın' });
    expect(within(confirm).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('alertdialog', { name: 'Para çekme gerçekleşmedi' })).toHaveTextContent('yetersiz bakiye');
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({ accountId: 'a1', amount: 500, description: null });
  });

  it('CashDialog_Retry_ReusesKey', async () => {
    withdrawal = json({ status: 503, title: 'down' }, 503);
    const user = await fillForm('Para çek', '500');
    const confirm = await screen.findByRole('alertdialog', { name: 'Para çekmeyi onaylayın' });
    await user.click(within(confirm).getByRole('button', { name: 'Onayla ve gönder' }));
    await user.click(await within(confirm).findByRole('button', { name: 'Tekrar dene' }));

    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(keyOf(posts()[0])).toBeTruthy();
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('CashDialog_AccountPassivatedDuringRetry_ConfirmStaysOpen', async () => {
    withdrawal = json({ status: 503, title: 'down' }, 503);
    const user = await fillForm('Para çek', '500');
    // The refetch after the lost response no longer lists the account as active.
    customerAccounts = [{ ...tl, status: 'Passive' }, passive];
    const confirm = await screen.findByRole('alertdialog', { name: 'Para çekmeyi onaylayın' });
    await user.click(within(confirm).getByRole('button', { name: 'Onayla ve gönder' }));
    expect(await within(confirm).findByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();

    // Back to the tab: the accounts are refetched.
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/customers/c9/accounts').length).toBeGreaterThan(1));
    focusManager.setFocused(undefined);

    expect(within(confirm).getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
    expect(confirm).toHaveTextContent('Vadesiz TL');
  });
});

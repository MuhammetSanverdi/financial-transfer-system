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

describe('CashDialog (customer)', () => {
  const usd = account({ id: 'm3', name: 'Dolar', accountNumber: '1000200030000333', currency: 'USD', balance: 50 });
  const small = account({ id: 'm1', name: 'Küçük TL', accountNumber: '1000200030000111', balance: 10 });
  const big = account({ id: 'm2', name: 'Ana TL', accountNumber: '1000200030000222', balance: 900 });
  const closed = account({ id: 'm4', name: 'Kapalı', accountNumber: '1000200030000444', status: 'Passive' });
  let fetchMock: ReturnType<typeof vi.fn>;
  let mine: unknown[];

  const posts = () => fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
  const myAccountCalls = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/accounts/me').length;

  beforeEach(() => {
    mine = [usd, small, closed, big];
    fetchMock = vi.fn((input: string, init?: RequestInit) =>
      routeFetch({
        'GET /api/accounts/me': json({ data: mine }),
        // The account page reads the same balance as the list, so a deposit moves both.
        'GET /api/accounts/m2': () => json({ data: (mine as { id: string }[]).find((a) => a.id === 'm2') }),
        'GET /api/accounts/m2/transactions': json({ data: historyPage([]) }),
        'GET /api/accounts/m1/transactions': json({ data: historyPage([]) }),
        'GET /api/accounts/m3/transactions': json({ data: historyPage([]) }),
        'GET /api/reports/summary': json({ status: 500, title: 'x' }, 500),
        'POST /api/transactions/deposits': () => {
          mine = [usd, small, closed, { ...big, balance: 1150 }];
          return json({ data: result({ type: 'Deposit', amount: 250 }) }, 201);
        },
        'POST /api/transactions/withdrawals': json(
          { status: 422, code: 'businessRule', title: 'x', data: result({ status: 'Failed', failureReason: 'InsufficientFunds', completedAt: null }) },
          422,
        ),
      })(input, init),
    );
    vi.stubGlobal('fetch', fetchMock);
    signIn('Customer');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  async function openFromAccountPage(action: 'Para yatır' | 'Para çek') {
    const user = userEvent.setup();
    renderApp('/hesaplar/m2');
    const button = await screen.findByRole('button', { name: action });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    return { user, dialog: await screen.findByRole('dialog', { name: 'Para yatır / çek' }) };
  }

  it('CashDialog_Customer_OffersOwnActiveAccountsWithoutCustomerPicker', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const actions = await screen.findByRole('navigation', { name: 'Hızlı işlemler' });
    await user.click(within(actions).getByRole('button', { name: 'Yatır / Çek' }));
    const dialog = await screen.findByRole('dialog', { name: 'Para yatır / çek' });

    expect(within(dialog).queryByRole('combobox', { name: 'Müşteri' })).not.toBeInTheDocument();
    const accountBox = within(dialog).getByRole('combobox', { name: 'Hesap' });
    await waitFor(() => expect(accountBox).toBeEnabled());
    await user.click(accountBox);
    // Active only, sorted: TL by balance, then USD.
    const names = screen.getAllByRole('option').map((o) => o.textContent);
    expect(names).toHaveLength(3);
    expect(names[0]).toContain('Ana TL');
    expect(names[1]).toContain('Küçük TL');
    expect(names[2]).toContain('Dolar');
  });

  it('CashDialog_FromAccountPage_PreselectsAccountAndMode', async () => {
    const { dialog } = await openFromAccountPage('Para çek');

    expect(within(dialog).getByRole('button', { name: 'Para çek' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Hesap' })).toHaveTextContent('Ana TL'));
  });

  it('CashDialog_CustomerDeposit_RefetchesBalancesAndShowsNewBalance', async () => {
    const { user, dialog } = await openFromAccountPage('Para yatır');
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Hesap' })).toHaveTextContent('Ana TL'));
    await user.type(within(dialog).getByLabelText('Tutar'), '250');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Para yatırmayı onaylayın' });
    expect(confirm).not.toHaveTextContent('Müşteri');
    const before = myAccountCalls();
    await user.click(within(confirm).getByRole('button', { name: 'Onayla ve gönder' }));

    const done = await screen.findByRole('alertdialog', { name: 'Para yatırıldı' });
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({ accountId: 'm2', amount: 250, description: null });
    await waitFor(() => expect(done).toHaveTextContent(/Yeni bakiye\s*1\.150,00/));
    expect(myAccountCalls()).toBeGreaterThan(before);

    // The page's own account card refetches too (a breadcrumb observer once blocked that refetch).
    await user.click(within(done).getByRole('button', { name: 'Kapat' }));
    const card = within(screen.getByRole('main')).getByText(/Kullanılabilir bakiye/).parentElement!;
    await waitFor(() => expect(card).toHaveTextContent('1.150,00'));
  });

  it('CashDialog_CustomerWithdraw422_ShowsInsufficientFunds', async () => {
    const { user, dialog } = await openFromAccountPage('Para çek');
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Hesap' })).toHaveTextContent('Ana TL'));
    await user.type(within(dialog).getByLabelText('Tutar'), '5000');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Para çekmeyi onaylayın' });
    await user.click(within(confirm).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('alertdialog', { name: 'Para çekme gerçekleşmedi' })).toHaveTextContent('yetersiz bakiye');
    expect(posts()[0][0]).toBe('/api/transactions/withdrawals');
  });

  it('CashDialog_PassiveAccountPage_HasNoCashActions', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/m4': json({ data: closed }),
        'GET /api/accounts/m4/transactions': json({ data: historyPage([]) }),
      }),
    );
    renderApp('/hesaplar/m4');
    expect(await screen.findByRole('button', { name: 'CSV indir' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'CSV indir' })).toBeEnabled());
    expect(screen.queryByRole('button', { name: 'Para yatır' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Para çek' })).not.toBeInTheDocument();
  });
});

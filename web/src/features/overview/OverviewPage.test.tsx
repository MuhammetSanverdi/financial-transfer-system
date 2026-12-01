import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

const history = {
  items: [
    {
      transactionId: 't1',
      transactionNumber: 'TX-0001',
      type: 'Transfer',
      status: 'Completed',
      direction: 'Debit',
      amount: 12.34,
      currency: 'TRY',
      balanceAfter: 87.76,
      counterpartyAccountNumber: '2000300040005555',
      description: 'Kira',
      failureReason: null,
      createdAt: '2026-11-30T19:41:00Z',
      completedAt: '2026-11-30T19:41:00Z',
    },
    {
      transactionId: 't2',
      transactionNumber: 'TX-0002',
      type: 'Withdrawal',
      status: 'Failed',
      direction: 'Debit',
      amount: 500,
      currency: 'TRY',
      balanceAfter: null,
      counterpartyAccountNumber: null,
      description: null,
      failureReason: 'InsufficientFunds',
      createdAt: '2026-11-30T19:40:00Z',
      completedAt: null,
    },
  ],
  nextCursor: null,
  hasMore: false,
};

const summary = {
  currencies: [
    { currency: 'USD', totalIn: 120, totalOut: 0, internalTransferVolume: 0, net: 120 },
    { currency: 'TRY', totalIn: 6420, totalOut: 3389.04, internalTransferVolume: 0, net: 3030.96 },
  ],
};

describe('OverviewPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    signIn('Customer');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('OverviewPage_Loading_ShowsSkeleton', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    renderApp('/');

    expect(await screen.findByRole('status', { name: 'Yükleniyor' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Bakiyeler' })).not.toBeInTheDocument();
  });

  it('OverviewPage_BalancesPerCurrency_FlowsAndMergedRecent', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({
          data: [
            account({ id: 'usd', currency: 'USD', name: 'Dolar', balance: 50, accountNumber: '1000200030000917' }),
            account({ id: 'try1', balance: 0.1 }),
            account({ id: 'try2', name: 'Birikim', balance: 0.2, accountNumber: '1000200030001111' }),
          ],
        }),
        'GET /api/reports/summary': json({ data: summary }),
        'GET /api/accounts/try1/transactions': json({ data: history }),
        'GET /api/accounts/try2/transactions': json({ data: { items: [], nextCursor: null, hasMore: false } }),
        'GET /api/accounts/usd/transactions': json({
          data: {
            items: [{ ...history.items[0], transactionId: 'u1', transactionNumber: 'TX-USD', direction: 'Credit', amount: 120, currency: 'USD', createdAt: '2026-11-30T20:00:00Z' }],
            nextCursor: null,
            hasMore: false,
          },
        }),
      }),
    );
    renderApp('/');

    // TRY is the big figure (two accounts summed in cents); USD is its own pill, never added to it.
    const balances = await screen.findByRole('region', { name: 'Bakiyeler' });
    expect(balances).toHaveTextContent('Bakiyeler · 3 hesap');
    expect(within(balances).getByText('0,30')).toHaveAttribute('data-tone', 'ink');
    expect(within(screen.getByRole('list', { name: 'Diğer para birimleri' })).getByRole('listitem')).toHaveTextContent('50,00 USD');
    // The main currency's last 30 days in the hero.
    expect(await within(balances).findByText('+6.420,00 ₺')).toBeInTheDocument();
    expect(balances).toHaveTextContent('Son 30 gün · +6.420,00 ₺ giren · −3.389,04 ₺ çıkan');

    // "Son 30 gün" panel: one row per currency, never summed; EUR is not held, so it is not listed.
    const flows = screen.getByRole('heading', { name: 'Son 30 gün' }).closest('section')!;
    const rows = within(flows).getAllByRole('listitem');
    expect(rows.map((r) => r.firstElementChild?.firstElementChild?.textContent)).toEqual(['TL', 'USD']);
    expect(rows[0]).toHaveTextContent('net +3.030,96 ₺');
    expect(rows[0]).toHaveTextContent('+6.420,00 ₺ giren');
    expect(rows[1]).toHaveTextContent('+120,00 USD giren');

    // Recent rows come from every account, newest first, each naming its account.
    const recent = screen.getByRole('heading', { name: 'Son hareketler' }).closest('section')!;
    const links = await within(recent).findAllByRole('link', { name: /transfer|Para/ });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/islemler/TX-USD', '/islemler/TX-0001', '/islemler/TX-0002']);
    expect(links[0].closest('li')).toHaveTextContent('Dolar');
    expect(links[1].closest('li')).toHaveTextContent('•••• 5555 · Kira · Vadesiz TL');
    const failed = links[2].closest('li')!;
    expect(failed).toHaveTextContent('✕ Gerçekleşmedi · yetersiz bakiye');
    expect(failed).toHaveTextContent('500,00 ₺');
    expect(failed).not.toHaveTextContent('−500,00');

    const summaryUrl = fetchMock.mock.calls.map((c) => c[0] as string).find((p) => p.startsWith('/api/reports/summary'))!;
    const params = new URL(summaryUrl, 'http://x').searchParams;
    const days = (Date.parse(params.get('to')!) - Date.parse(params.get('from')!)) / 86_400_000;
    expect(days).toBe(29);
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain('/api/accounts/try1/transactions?PageSize=5');
  });

  it('OverviewPage_QuickActions_OpenTheRightThings', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [account({ id: 'try1', balance: 10 })] }),
        'GET /api/reports/summary': json({ data: summary }),
        'GET /api/accounts/try1/transactions': json({ data: history }),
        'GET /api/accounts/lookup': json({ status: 404 }, 404),
      }),
    );
    renderApp('/');

    const actions = await screen.findByRole('navigation', { name: 'Hızlı işlemler' });
    expect(within(actions).getByRole('link', { name: 'Toplu transfer' })).toHaveAttribute('href', '/toplu-transfer');
    expect(within(actions).getByRole('link', { name: 'Raporlar' })).toHaveAttribute('href', '/raporlar');

    // "Para gönder" is the shell's send-money modal, not a page.
    await user.click(within(actions).getByRole('button', { name: 'Para gönder' }));
    expect(await screen.findByRole('dialog', { name: 'Para gönder' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Para gönder' })).not.toBeInTheDocument();

    await user.click(within(actions).getByRole('button', { name: 'Hesap aç' }));
    expect(screen.getByRole('dialog', { name: 'Hesap aç' })).toBeInTheDocument();
  });

  it('OverviewPage_Empty_ShowsOpenAccountAction', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [] }) }));
    renderApp('/');

    expect(await screen.findByText('Henüz hesabınız yok.')).toBeInTheDocument();
    const actions = screen.getAllByRole('button', { name: 'Hesap aç' });
    expect(actions).toHaveLength(1);
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Para gönder' })).not.toBeInTheDocument();

    await user.click(actions[0]);
    expect(screen.getByRole('dialog', { name: 'Hesap aç' })).toBeInTheDocument();
    expect(screen.getByLabelText('Hesap adı')).toHaveFocus();
  });

  it('OverviewPage_Error_ShowsRetry', async () => {
    const user = userEvent.setup();
    let fail = true;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': () => (fail ? json({ status: 500, title: 'An unexpected error occurred.' }, 500) : json({ data: [] })),
      }),
    );
    renderApp('/');

    // A 5xx gets one automatic retry before the error state shows.
    const title = await screen.findByText('Bilgiler yüklenemedi.', {}, { timeout: 4000 });
    const alert = title.closest<HTMLElement>('[role="alert"]')!;
    expect(within(alert).getByText('Sunucuda bir sorun oluştu.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Özet' })).toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Tekrar dene' }));
    expect(await screen.findByText('Henüz hesabınız yok.')).toBeInTheDocument();
  });
});

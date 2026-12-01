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

function statFor(label: string): HTMLElement {
  return screen.getByText(label).parentElement!;
}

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
    expect(screen.queryByText('TL bakiye')).not.toBeInTheDocument();
  });

  it('OverviewPage_SumsBalancesPerCurrency', async () => {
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
      }),
    );
    renderApp('/');

    expect(await screen.findByText('TL bakiye')).toBeInTheDocument();
    expect(statFor('TL bakiye')).toHaveTextContent('0,30 ₺');
    expect(statFor('TL bakiye')).toHaveTextContent('2 hesap');
    expect(statFor('USD bakiye')).toHaveTextContent('50,00 USD');
    // The subtitle names the same window as the flow tiles.
    expect(screen.getByText('Son 30 gün · 3 hesap')).toBeInTheDocument();
    // TRY is the big figure; USD is its own line, never added to it.
    expect(await screen.findByText('+6.420,00')).toBeInTheDocument();
    expect(statFor('Son 30 gün giren')).toHaveTextContent('+6.420,00 ₺+120,00 USD');
    // Big figures stay ink even for incoming money (spec §4).
    expect(screen.getByText('+6.420,00')).toHaveAttribute('data-tone', 'ink');
    expect(statFor('Son 30 gün çıkan')).toHaveTextContent('−3.389,04 ₺');
    expect(statFor('Son 30 gün çıkan')).not.toHaveTextContent('USD');

    // Last transactions come from the first TRY account and link to their detail.
    const title = await screen.findByRole('link', { name: 'Giden transfer' });
    expect(title).toHaveAttribute('href', '/islemler/TX-0001');
    expect(title.closest('tr')).toHaveTextContent('•••• 5555 · Kira');
    const failed = screen.getByRole('link', { name: 'Para çekme' }).closest('tr')!;
    expect(failed).toHaveTextContent('✕ Gerçekleşmedi · yetersiz bakiye');
    expect(failed).toHaveTextContent('500,00 ₺');
    expect(failed).not.toHaveTextContent('−500,00');
    expect(screen.getByRole('link', { name: 'Tüm geçmiş' })).toHaveAttribute('href', '/hesaplar/try1');
    // Opens the transfer modal (SendMoney.test.tsx) instead of leaving the page.
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'Para gönder' })).toHaveAttribute('aria-haspopup', 'dialog');

    const summaryUrl = fetchMock.mock.calls.map((c) => c[0] as string).find((p) => p.startsWith('/api/reports/summary'))!;
    const params = new URL(summaryUrl, 'http://x').searchParams;
    const days = (Date.parse(params.get('to')!) - Date.parse(params.get('from')!)) / 86_400_000;
    expect(days).toBe(29);
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain('/api/accounts/try1/transactions?PageSize=5');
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

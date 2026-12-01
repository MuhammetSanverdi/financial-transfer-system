import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyItem, historyPage, historyRequests } from '../../test/history';

describe('AccountDetailPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    signIn('Customer');
  });
  const { createObjectURL, revokeObjectURL } = URL;
  afterEach(() => {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    session.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AccountDetailPage_NewFilter_KeepsRowsDimmedUntilNewOnesArrive', async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => {};
    const route = routeFetch({
      'GET /api/accounts/a1': json({ data: account() }),
      'GET /api/accounts/a1/transactions': json({ data: historyPage([historyItem()]) }),
    });
    fetchMock.mockImplementation((input: string, init?: RequestInit) =>
      input.includes('Type=Deposit') ? new Promise<Response>((resolve) => (release = resolve)) : route(input, init),
    );
    renderApp('/hesaplar/a1');
    const row = await screen.findByRole('link', { name: 'Giden transfer' });

    await user.click(screen.getByRole('button', { name: 'Yatırma' }));

    // The old rows stay in place, marked busy, instead of collapsing to a skeleton.
    await waitFor(() => expect(row.closest('[aria-busy="true"]')).not.toBeNull());
    expect(row).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Yükleniyor' })).not.toBeInTheDocument();

    release(json({ data: historyPage([]) }));
    expect(await screen.findByText('Bu filtrelerle işlem yok')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Giden transfer' })).not.toBeInTheDocument();
  });

  it('AccountDetailPage_LoadMore_AppendsNextPage', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account({ balance: 23030.96 }) }),
        'GET /api/accounts/a1/transactions': (_init, url) => {
          const q = new URL(url, 'http://x').searchParams;
          if (q.get('Cursor') === 'c1')
            return json({
              data: historyPage([
                historyItem({
                  transactionId: 't3',
                  transactionNumber: 'TX-3',
                  type: 'Withdrawal',
                  status: 'Failed',
                  direction: 'Debit',
                  amount: 500,
                  balanceAfter: null,
                  counterpartyAccountNumber: null,
                  description: null,
                  failureReason: 'InsufficientFunds',
                }),
              ]),
            });
          return json({
            data: historyPage(
              [
                historyItem(),
                historyItem({ transactionId: 't2', transactionNumber: 'TX-2', direction: 'Credit', amount: 40, balanceAfter: 100.1 }),
              ],
              'c1',
            ),
          });
        },
      }),
    );
    renderApp('/hesaplar/a1');

    expect(await screen.findByRole('heading', { level: 1, name: 'Vadesiz TL' })).toBeInTheDocument();
    // A way back to the list, and the breadcrumb names the account.
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Hesaplarım' })).toHaveAttribute('href', '/hesaplar');
    // The top bar is the first header; panels have their own.
    expect(screen.getAllByRole('banner')[0]).toHaveTextContent('Bireysel/Hesaplarım/Vadesiz TL');
    // The owner sees the full number here.
    expect(screen.getByText('1000 2000 3000 4821')).toBeInTheDocument();
    expect(screen.getByText('23.030,96')).toHaveAttribute('data-tone', 'ink');
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'Para gönder' })).toHaveAttribute('aria-haspopup', 'dialog');

    const out = await screen.findByRole('link', { name: 'Giden transfer' });
    expect(out).toHaveAttribute('href', '/islemler/TX-0001');
    // Counterparty, description and the Istanbul time; the balance after it under the amount.
    expect(out.closest('li')).toHaveTextContent('•••• 5555 · Kira · 22:41');
    // A completed row stays quiet: no status text.
    expect(out.closest('li')).not.toHaveTextContent('Tamamlandı');
    expect(out.closest('li')).toHaveTextContent('−12,34 ₺');
    expect(out.closest('li')).toHaveTextContent('Bakiye 87,76');
    expect(screen.getByRole('link', { name: 'Gelen transfer' }).closest('li')).toHaveTextContent('+40,00 ₺');
    // Rows sit under their Istanbul day; the newest completed row gives the day's closing balance.
    const day = out.closest('section')!;
    expect(within(day).getByRole('heading', { level: 3 })).toHaveTextContent(/30 Kasım/);
    expect(day).toHaveTextContent('Gün sonu 87,76 ₺');
    expect(screen.getByText('2 gösteriliyor')).toBeInTheDocument();

    const first = historyRequests(fetchMock)[0];
    expect(first.get('SortBy')).toBe('CreatedAt');
    expect(first.get('SortDirection')).toBe('Desc');
    expect(first.has('Cursor')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Daha fazla göster' }));

    const failed = (await screen.findByRole('link', { name: 'Para çekme' })).closest('li')!;
    expect(failed).toHaveTextContent('✕ Gerçekleşmedi · yetersiz bakiye');
    expect(failed).toHaveTextContent('500,00 ₺');
    expect(failed).not.toHaveTextContent('−500,00');
    expect(failed).toHaveTextContent('Bakiye değişmedi');
    expect(screen.getByText('3 gösteriliyor')).toBeInTheDocument();
    // Earlier rows stay; the new page's row on the same day joins that day's group.
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    const links = within(failed.closest('section')!).getAllByRole('link').map((l) => l.textContent);
    expect(links).toEqual(['Giden transfer', 'Gelen transfer', 'Para çekme']);
    expect(screen.queryByRole('button', { name: 'Daha fazla göster' })).not.toBeInTheDocument();
  });

  it('AccountDetailPage_ForeignAccount404_ShowsNotFound', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/foreign': json({ status: 404, title: 'Hesap bulunamadı.' }, 404),
      }),
    );
    renderApp('/hesaplar/foreign');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sayfa bulunamadı' })).toBeInTheDocument();
    expect(historyRequests(fetchMock)).toHaveLength(0);
    // A 4xx is final: no retry.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('AccountDetailPage_Csv_DownloadsFilteredFile', async () => {
    const user = userEvent.setup();
    // jsdom has no object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let exportFails = false;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': json({ data: historyPage([historyItem()]) }),
        'GET /api/accounts/a1/transactions/export': () =>
          exportFails ? json({ status: 500, title: 'Sunucu hatası' }, 500) : new Response('a;b\n', { status: 200 }),
      }),
    );
    renderApp('/hesaplar/a1?from=2026-11-01&to=2026-11-30&type=Transfer');
    await screen.findByRole('link', { name: 'Giden transfer' });

    await user.click(screen.getByRole('button', { name: 'CSV indir' }));

    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('hesap-4821-2026-11-01-2026-11-30.csv');
    const exportUrl = fetchMock.mock.calls.map((c) => c[0] as string).find((u) => u.includes('/export'))!;
    const q = new URL(exportUrl, 'http://x').searchParams;
    expect(q.get('From')).toBe('2026-11-01');
    expect(q.get('To')).toBe('2026-11-30');
    expect(q.get('Type')).toBe('Transfer');
    expect(q.has('Cursor')).toBe(false);

    exportFails = true;
    await user.click(screen.getByRole('button', { name: 'CSV indir' }));
    expect(await screen.findByText('CSV indirilemedi')).toBeInTheDocument();
    expect(click).toHaveBeenCalledTimes(1);
  });
});

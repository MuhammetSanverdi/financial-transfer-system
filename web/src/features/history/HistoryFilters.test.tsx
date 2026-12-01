import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyItem, historyPage, historyRequests } from '../../test/history';

const first = historyItem({ transactionId: 't1', transactionNumber: 'TX-1' });
const second = historyItem({ transactionId: 't2', transactionNumber: 'TX-2', type: 'Deposit', direction: 'Credit' });

describe('HistoryFilters', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    signIn('Customer');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('HistoryFilters_MinGreaterThanMax_ShowsErrorAndDoesNotQuery', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': json({ data: historyPage([first]) }),
      }),
    );
    const router = renderApp('/hesaplar/a1');
    await screen.findByRole('link', { name: 'Giden transfer' });

    // Turkish input is accepted and sent in API form.
    await user.type(screen.getByLabelText('En az tutar'), '1.250,50');
    await user.tab();
    expect(historyRequests(fetchMock).at(-1)?.get('MinAmount')).toBe('1250.5');
    expect(router.state.location.search).toBe('?min=1250.5');

    await user.type(screen.getByLabelText('En çok tutar'), '100');
    await user.tab();

    expect(await screen.findByText('En çok tutar, en az tutardan küçük olamaz.')).toBeInTheDocument();
    expect(screen.getByLabelText('En çok tutar')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Filtreleri düzeltin.')).toBeInTheDocument();
    expect(historyRequests(fetchMock).some((q) => q.has('MaxAmount'))).toBe(false);
    expect(screen.getByRole('button', { name: 'CSV indir' })).toBeDisabled();
  });

  it('HistoryFilters_InvalidAmount_ShowsFieldMessageAndKeepsUrl', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': json({ data: historyPage([first]) }),
      }),
    );
    const router = renderApp('/hesaplar/a1');
    await screen.findByRole('link', { name: 'Giden transfer' });

    await user.type(screen.getByLabelText('En az tutar'), '12,345{Enter}');

    expect(screen.getByText('En fazla 2 ondalık basamak.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(historyRequests(fetchMock)).toHaveLength(1);
  });

  it('HistoryFilters_Change_ResetsCursor', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': (_init, url) => {
          const q = new URL(url, 'http://x').searchParams;
          if (q.get('Cursor') === 'c1') return json({ data: historyPage([second]) });
          return json({ data: historyPage([first], 'c1') });
        },
      }),
    );
    const router = renderApp('/hesaplar/a1');
    await screen.findByRole('link', { name: 'Giden transfer' });

    await user.click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByText('2 gösteriliyor')).toBeInTheDocument();
    expect(historyRequests(fetchMock).at(-1)?.get('Cursor')).toBe('c1');

    await user.click(screen.getByRole('combobox', { name: 'Sıralama' }));
    await user.click(screen.getByRole('option', { name: 'Tutar: büyükten küçüğe' }));

    expect(await screen.findByText('1 gösteriliyor')).toBeInTheDocument();
    const last = historyRequests(fetchMock).at(-1)!;
    expect(last.get('SortBy')).toBe('Amount');
    expect(last.get('SortDirection')).toBe('Desc');
    expect(last.has('Cursor')).toBe(false);
    expect(router.state.location.search).toBe('?sort=Amount');
  });

  it('HistoryFilters_EmptyResult_OffersClear', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': (_init, url) =>
          json({ data: historyPage(url.includes('Status=Failed') ? [] : [first]) }),
      }),
    );
    const router = renderApp('/hesaplar/a1?status=Failed');

    expect(await screen.findByText('Bu filtrelerle işlem yok')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Durum' })).toHaveTextContent('Gerçekleşmedi');
    // One in the filter bar, one in the empty state.
    const [inBar] = screen.getAllByRole('button', { name: 'Filtreleri temizle' });

    await user.click(inBar);

    expect(await screen.findByRole('link', { name: 'Giden transfer' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(screen.queryByRole('button', { name: 'Filtreleri temizle' })).not.toBeInTheDocument();
  });

  it('HistoryFilters_PickDate_UpdatesUrlAndQuery', async () => {
    // The empty "to" picker opens on today's month.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T09:00:00Z'));
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': json({ data: historyPage([first]) }),
      }),
    );
    const router = renderApp('/hesaplar/a1?from=2026-11-10');
    await screen.findByRole('link', { name: 'Giden transfer' });
    expect(screen.getByRole('button', { name: /Başlangıç/ })).toHaveTextContent('10.11.2026');

    await user.click(screen.getByRole('button', { name: /Bitiş/ }));
    // "to" cannot start before "from".
    expect(screen.getByRole('gridcell', { name: '9 Kasım 2026 Pazartesi' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('gridcell', { name: '12 Kasım 2026 Perşembe' }));

    expect(router.state.location.search).toBe('?from=2026-11-10&to=2026-11-12');
    expect(historyRequests(fetchMock).at(-1)?.get('To')).toBe('2026-11-12');
    expect(screen.getByRole('button', { name: /Bitiş/ })).toHaveTextContent('12.11.2026');
  });

  it('HistoryFilters_ImpossibleDateInUrl_ShowsErrorAndDoesNotQuery', async () => {
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/a1': json({ data: account() }) }));
    renderApp('/hesaplar/a1?from=2026-13-45');

    expect(await screen.findByText('Geçerli bir tarih girin.')).toBeInTheDocument();
    expect(screen.getByText('Filtreleri düzeltin.')).toBeInTheDocument();
    expect(historyRequests(fetchMock)).toHaveLength(0);
  });

  it('HistoryFilters_PendingStatusInUrl_IsSelectedAndSent', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/a1': json({ data: account() }),
        'GET /api/accounts/a1/transactions': json({ data: historyPage([first]) }),
      }),
    );
    renderApp('/hesaplar/a1?status=Pending');

    await screen.findByRole('link', { name: 'Giden transfer' });
    expect(screen.getByRole('combobox', { name: 'Durum' })).toHaveTextContent('Beklemede');
    expect(historyRequests(fetchMock)[0].get('Status')).toBe('Pending');
  });
  it('HistoryFilters_Phone_FiltersInSheetWithActiveCount', async () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      matches: q.includes('max-width'),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    try {
      const user = userEvent.setup();
      fetchMock.mockImplementation(
        routeFetch({
          'GET /api/accounts/a1': json({ data: account() }),
          'GET /api/accounts/a1/transactions': json({ data: historyPage([first]) }),
        }),
      );
      const router = renderApp('/hesaplar/a1?type=Transfer');
      await screen.findByRole('link', { name: 'Giden transfer' });

      // One button instead of the seven controls; the count says a filter is on.
      expect(screen.queryByLabelText('En az tutar')).not.toBeInTheDocument();
      const open = screen.getByRole('button', { name: 'Filtrele · 1' });
      await user.click(open);
      const sheet = screen.getByRole('dialog', { name: 'Filtrele' });
      expect(within(sheet).getByRole('combobox', { name: 'Tür' })).toHaveTextContent('Transfer');

      // A typed amount applies when the sheet closes, even without a blur.
      await user.type(within(sheet).getByLabelText('En az tutar'), '50');
      await user.click(within(sheet).getByRole('button', { name: 'Sonuçları göster' }));
      expect(screen.queryByRole('dialog', { name: 'Filtrele' })).not.toBeInTheDocument();
      expect(router.state.location.search).toBe('?type=Transfer&min=50');
      expect(screen.getByRole('button', { name: 'Filtrele · 2' })).toHaveFocus();
    } finally {
      // @ts-expect-error jsdom has no matchMedia
      delete window.matchMedia;
    }
  });
});

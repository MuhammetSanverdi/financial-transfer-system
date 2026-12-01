import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyItem, historyPage, historyRequests } from '../../test/history';

// Admin rows have no account perspective: both parties instead of a counterparty.
const adminItem = historyItem({
  direction: null,
  balanceAfter: null,
  counterpartyAccountNumber: null,
  sourceAccountNumber: '1000200030001234',
  targetAccountNumber: '2000300040005678',
});
const customer = { id: 'c9', fullName: 'Mehmet Kaya', email: 'm@ft.local', phoneNumber: '+905551234567', accountCount: 1, createdAt: '2026-11-01T09:00:00Z' };

describe('TransactionsPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(
      routeFetch({
        'GET /api/transactions': json({ data: historyPage([adminItem], 'next') }),
        'GET /api/customers': json({ data: { items: [customer], page: 1, pageSize: 10, totalCount: 1 } }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    signIn('Admin');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('TransactionsPage_CustomerFilter_AddsCustomerIdParam', async () => {
    const user = userEvent.setup();
    const router = renderApp('/yonetim/islemler');

    expect(await screen.findByRole('heading', { level: 1, name: 'İşlemler' })).toBeInTheDocument();
    await screen.findByText('Transfer');
    expect(historyRequests(fetchMock).at(-1)?.has('customerId')).toBe(false);

    await user.click(screen.getByRole('combobox', { name: 'Müşteri' }));
    await user.click(await screen.findByRole('option', { name: /Mehmet Kaya/ }));

    await waitFor(() => expect(historyRequests(fetchMock).at(-1)?.get('customerId')).toBe('c9'));
    expect(router.state.location.search).toContain('customer=c9');
  });

  it('TransactionsPage_Rows_ShowBothPartiesMasked', async () => {
    renderApp('/yonetim/islemler');

    const row = (await screen.findByText('•••• 1234 → •••• 5678')).closest('tr')!;
    expect(row).toHaveTextContent('Kira');
    expect(row).toHaveTextContent('TX-0001');
    // Rows sit under their Istanbul day.
    expect(screen.getByRole('columnheader', { name: /30 Kasım/ })).toBeInTheDocument();
  });

  it('TransactionsPage_Kpis_FromStatsPerCurrency', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions': json({ data: historyPage([adminItem]) }),
        'GET /api/reports/transaction-stats': json({
          data: {
            byType: [
              { type: 'Transfer', currency: 'TRY', completedCount: 3, failedCount: 1, completedAmount: 100.1, failedAmount: 50 },
              { type: 'Deposit', currency: 'TRY', completedCount: 1, failedCount: 0, completedAmount: 0.2, failedAmount: 0 },
              { type: 'Transfer', currency: 'USD', completedCount: 1, failedCount: 0, completedAmount: 40, failedAmount: 0 },
            ],
            totalCompleted: 5,
            totalFailed: 1,
            successRate: 0.83,
          },
        }),
      }),
    );
    renderApp('/yonetim/islemler?from=2026-11-01&to=2026-11-30');

    const kpis = await screen.findByRole('region', { name: 'Göstergeler · 01.11.2026 – 30.11.2026' });
    expect(await within(kpis).findByText('Hacim · TL')).toBeInTheDocument();
    expect(kpis).toHaveTextContent('İşlem sayısı6');
    expect(kpis).toHaveTextContent('Gerçekleşmeyen1');
    // Volumes per currency, summed in cents, never across currencies.
    expect(within(kpis).getByText('Hacim · TL').parentElement).toHaveTextContent('100,30 ₺');
    expect(within(kpis).getByText('Hacim · USD').parentElement).toHaveTextContent('40,00 USD');
    const stats = fetchMock.mock.calls.map((c) => c[0] as string).find((u) => u.includes('transaction-stats'))!;
    expect(new URL(stats, 'http://x').searchParams.get('from')).toBe('2026-11-01');
  });

  it('TransactionsPage_CashRows_ShowOneSide', async () => {
    const deposit = historyItem({ ...adminItem, transactionId: 'd1', type: 'Deposit', sourceAccountNumber: null, description: null });
    const withdrawal = historyItem({ ...adminItem, transactionId: 'w1', type: 'Withdrawal', targetAccountNumber: null, description: null });
    fetchMock.mockImplementation(routeFetch({ 'GET /api/transactions': json({ data: historyPage([deposit, withdrawal]) }) }));
    renderApp('/yonetim/islemler');

    expect(await screen.findByText('→ •••• 5678')).toBeInTheDocument();
    expect(screen.getByText('•••• 1234 →')).toBeInTheDocument();
  });

  it('TransactionsPage_ClearFilters_KeepsCustomerScope', async () => {
    const user = userEvent.setup();
    const router = renderApp('/yonetim/islemler?type=Deposit&status=Failed&customer=c9&customerName=Mehmet+Kaya');

    await screen.findByText('•••• 1234 → •••• 5678');
    // The type filter is the segment; "Tümü" clears it and keeps the customer scope.
    await user.click(screen.getByRole('button', { name: 'Tümü' }));
    await waitFor(() => expect(router.state.location.search).not.toContain('type='));
    expect(router.state.location.search).toContain('customer=c9');

    // "Tümünü temizle" under the chips drops the filters first, the scope stays.
    await user.click(screen.getByRole('button', { name: 'Tümünü temizle' }));
    await waitFor(() => expect(router.state.location.search).not.toContain('status='));
    expect(router.state.location.search).toContain('customer=c9');
  });

  it('TransactionsPage_LoadMore_SendsCursor', async () => {
    const user = userEvent.setup();
    renderApp('/yonetim/islemler');

    await user.click(await screen.findByRole('button', { name: 'Daha fazla göster' }));
    await waitFor(() => expect(historyRequests(fetchMock).at(-1)?.get('Cursor')).toBe('next'));
  });
});

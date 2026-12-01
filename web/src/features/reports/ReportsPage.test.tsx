import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

describe('ReportsPage', () => {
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

  it('ReportsPage_RangeOver366Days_ShowsErrorWithoutRequest', async () => {
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [account()] }) }));
    renderApp('/raporlar?tab=istatistik&r=ozel&from=2025-01-01&to=2026-12-01');

    expect(await screen.findByText('Aralık en fazla 366 gün olabilir.')).toBeInTheDocument();
    expect(screen.getByLabelText('Bitiş')).toHaveAttribute('aria-invalid', 'true');
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('/api/reports/'))).toBe(false);
  });

  it('ReportsPage_CustomRange_PickerWritesUrl', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [account()] }) }));
    const router = renderApp('/raporlar?tab=istatistik&r=ozel&from=2026-10-01&to=2026-10-31');

    await user.click(await screen.findByRole('button', { name: /Başlangıç/ }));
    expect(screen.getByRole('grid', { name: 'Ekim 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('gridcell', { name: '5 Ekim 2026 Pazartesi' }));

    expect(new URLSearchParams(router.state.location.search).get('from')).toBe('2026-10-05');
    expect(screen.getByRole('button', { name: /Başlangıç/ })).toHaveTextContent('05.10.2026');
  });

  it('StatsTab_ShowsSuccessRatePercent', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [account()] }),
        'GET /api/reports/transaction-stats': json({
          data: {
            byType: [
              { type: 'Transfer', currency: 'TRY', completedCount: 3, failedCount: 1, completedAmount: 1500, failedAmount: 200 },
            ],
            totalCompleted: 3,
            totalFailed: 1,
            successRate: 0.75,
          },
        }),
      }),
    );
    renderApp('/raporlar?tab=istatistik');

    // The skeleton already shows the labels; wait for the table.
    await screen.findByRole('cell', { name: 'Transfer' });
    const label = screen.getByText('Başarı oranı');
    expect(within(label.parentElement as HTMLElement).getByText('%75')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Transfer' })).toBeInTheDocument();
  });

  it('StatementTab_ShowsOpeningAndClosing', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [account()] }),
        'GET /api/reports/accounts/a1/statement': json({
          data: {
            accountId: 'a1',
            accountNumber: '1000200030004821',
            currency: 'TRY',
            from: '2026-12-01',
            to: '2026-12-01',
            openingBalance: 1000,
            closingBalance: 1250.5,
            totalIn: 300.5,
            totalOut: 50,
            lines: [
              {
                createdAt: '2026-12-01T09:00:00Z',
                transactionNumber: 'TX-1',
                type: 'Deposit',
                direction: 'Credit',
                amount: 300.5,
                balanceAfter: 1300.5,
                description: 'Maaş',
              },
            ],
          },
        }),
      }),
    );
    renderApp('/raporlar');

    // The skeleton already shows the labels; wait for the rows.
    await screen.findByRole('link', { name: 'Para yatırma' });
    const opening = screen.getByText('Açılış bakiyesi');
    expect(opening.parentElement).toHaveTextContent('1.000,00 ₺');
    expect(screen.getByText('Kapanış bakiyesi').parentElement).toHaveTextContent('1.250,50 ₺');
    expect(screen.getByRole('link', { name: 'Para yatırma' })).toHaveAttribute('href', '/islemler/TX-1');
  });

  it('ReportsPage_Default_IsLast30DaysLikeOverview', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    try {
      fetchMock.mockImplementation(
        routeFetch({
          'GET /api/accounts/me': json({ data: [account()] }),
          'GET /api/reports/transaction-stats': json({ data: { byType: [], totalCompleted: 0, totalFailed: 0, successRate: 0 } }),
        }),
      );
      renderApp('/raporlar?tab=istatistik');

      expect(await screen.findByRole('button', { name: 'Son 30 gün' })).toHaveAttribute('aria-pressed', 'true');
      const statsUrl = () => fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/transaction-stats'));
      await waitFor(() => expect(statsUrl()).toBeDefined());
      const stats = statsUrl();
      const query = new URL(stats!, 'http://x').searchParams;
      expect(query.get('from')).toBe('2026-11-02');
      expect(query.get('to')).toBe('2026-12-01');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ReportsPage_Range367Days_Rejected', async () => {
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [account()] }) }));
    renderApp('/raporlar?tab=istatistik&r=ozel&from=2025-11-30&to=2026-12-01');
    expect(await screen.findByText('Aralık en fazla 366 gün olabilir.')).toBeInTheDocument();
  });

  it('ScopePicker_Admin_SystemWideShowsInternalVolumeAndCustomerScopeHidesIt', async () => {
    session.clear();
    signIn('Admin');
    const user = userEvent.setup();
    const stats = { byType: [], totalCompleted: 1, totalFailed: 0, successRate: 1 };
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers': json({
          data: { items: [{ id: 'c9', fullName: 'Mehmet Kaya', email: 'm@ft.local', phoneNumber: '', accountCount: 1, createdAt: '2026-11-01T09:00:00Z' }] },
        }),
        'GET /api/customers/c9/accounts': json({ data: [] }),
        'GET /api/reports/transaction-stats': json({ data: stats }),
        'GET /api/reports/summary': json({
          data: { currencies: [{ currency: 'TRY', totalIn: 10, totalOut: 5, internalTransferVolume: 777, net: 5 }] },
        }),
      }),
    );
    renderApp('/raporlar?tab=istatistik');

    expect(await screen.findByText('İç transfer hacmi')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Müşteri' }));
    await user.click(await screen.findByRole('option', { name: /Mehmet Kaya/ }));

    await screen.findByRole('button', { name: 'Müşteriyi temizle' });
    expect(screen.getByRole('combobox', { name: 'Müşteri' })).toHaveValue('Mehmet Kaya');
    expect(screen.queryByText('İç transfer hacmi')).not.toBeInTheDocument();
    const statsUrls = fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('transaction-stats'));
    expect(statsUrls.at(-1)).toContain('customerId=c9');
    expect(statsUrls[0]).not.toContain('customerId');
    // /api/accounts/me is customer-only; an admin must not call it.
    expect(fetchMock.mock.calls.some((c) => String(c[0]).startsWith('/api/accounts/me'))).toBe(false);

    // Clearing the customer goes back to the whole system.
    await user.click(screen.getByRole('button', { name: 'Müşteriyi temizle' }));
    expect(screen.getByRole('combobox', { name: 'Müşteri' })).toHaveValue('');
    expect(await screen.findByText('İç transfer hacmi')).toBeInTheDocument();
  });
});

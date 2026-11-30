import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyItem, historyPage, historyRequests } from '../../test/history';

const customer = { id: 'c9', fullName: 'Mehmet Kaya', email: 'm@ft.local', phoneNumber: '+905551234567', accountCount: 1, createdAt: '2026-11-01T09:00:00Z' };

describe('TransactionsPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(
      routeFetch({
        'GET /api/transactions': json({ data: historyPage([historyItem({ direction: null })], 'next') }),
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

  it('TransactionsPage_LoadMore_SendsCursor', async () => {
    const user = userEvent.setup();
    renderApp('/yonetim/islemler');

    await user.click(await screen.findByRole('button', { name: 'Daha fazla göster' }));
    await waitFor(() => expect(historyRequests(fetchMock).at(-1)?.get('Cursor')).toBe('next'));
  });
});

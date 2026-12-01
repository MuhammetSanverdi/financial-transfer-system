import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { routeFetch } from '../../test/api';
import { createMemoryRouter } from 'react-router';
import { render } from '@testing-library/react';
import { account } from '../../test/api';
import { Providers } from '../../app/Providers';
import { AppRouter, routes } from '../../app/router';
import { json, renderApp, signIn } from '../../test/auth';

const detail = {
  transactionId: 't1',
  transactionNumber: 'FT20261130C8EGJ3E187',
  type: 'Transfer',
  status: 'Completed',
  amount: 25.5,
  currency: 'TRY',
  description: 'Akşam yemeği',
  failureReason: null,
  createdAt: '2026-11-30T17:53:55Z',
  completedAt: '2026-11-30T17:53:56Z',
  sourceAccountNumber: '1000200030004821',
  targetAccountNumber: '9606057903695905',
  batchId: null,
  ledgerEntries: [
    { accountNumber: '1000200030004821', direction: 'Debit', amount: 25.5, balanceAfter: 22702.8, createdAt: '2026-11-30T17:53:56Z' },
  ],
};

describe('TransactionDetailPage', () => {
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

  it('TransactionDetailPage_ShowsDetailAndOwnEntries', async () => {
    fetchMock.mockImplementation(
      routeFetch({ 'GET /api/transactions/FT20261130C8EGJ3E187': json({ data: detail }) }),
    );
    renderApp('/islemler/FT20261130C8EGJ3E187');

    // The customer's side: an outgoing transfer, signed like the list.
    expect(await screen.findByRole('heading', { level: 1, name: 'Giden transfer' })).toBeInTheDocument();
    expect(screen.getByText('Tamamlandı').parentElement).toHaveTextContent('−25,50 ₺');
    expect(screen.getByText('Tarih', { selector: 'dt' }).parentElement).toHaveTextContent('30.11.2026 20:53 TSİ');
    // Same minute: no separate completion row, and no "Tür" row repeating the title.
    expect(screen.queryByText('Tamamlanma')).not.toBeInTheDocument();
    expect(screen.queryByText('Tür', { selector: 'dt' })).not.toBeInTheDocument();
    expect(screen.getByText('FT20261130C8EGJ3E187')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'İşlem numarasını kopyala' })).toBeInTheDocument();
    expect(screen.getByText('Gönderen hesap').parentElement).toHaveTextContent('•••• 4821');
    expect(screen.getByText('Alıcı hesap').parentElement).toHaveTextContent('•••• 5905');
    expect(screen.getByText('Açıklama').parentElement).toHaveTextContent('Akşam yemeği');
    expect(document.body).not.toHaveTextContent('9606057903695905');

    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('−25,50 ₺');
    expect(rows[1]).toHaveTextContent('22.702,80 ₺');
  });

  it('TransactionDetailPage_Failed_ShowsReason', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT1': json({
          data: { ...detail, transactionNumber: 'FT1', status: 'Failed', failureReason: 'InsufficientFunds', completedAt: null, ledgerEntries: [] },
        }),
      }),
    );
    renderApp('/islemler/FT1');

    expect(await screen.findByText('Gerçekleşmedi · yetersiz bakiye', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Hesap hareketi yok.')).toBeInTheDocument();
  });

  it('TransactionDetailPage_Incoming_TitleAndPlusSign', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT2': json({
          data: {
            ...detail,
            transactionNumber: 'FT2',
            completedAt: '2026-11-30T18:10:00Z',
            ledgerEntries: [{ ...detail.ledgerEntries[0], accountNumber: '9606057903695905', direction: 'Credit' }],
          },
        }),
      }),
    );
    renderApp('/islemler/FT2');

    expect(await screen.findByRole('heading', { level: 1, name: 'Gelen transfer' })).toBeInTheDocument();
    expect(screen.getByText('Tamamlandı').parentElement).toHaveTextContent('+25,50 ₺');
    expect(screen.getByText('Tamamlanma').parentElement).toHaveTextContent('30.11.2026 21:10 TSİ');
  });

  it('TransactionDetailPage_Admin_UnsignedTypeTitle', async () => {
    session.clear();
    signIn('Admin');
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT3': json({
          data: {
            ...detail,
            transactionNumber: 'FT3',
            ledgerEntries: [
              detail.ledgerEntries[0],
              { ...detail.ledgerEntries[0], accountNumber: '9606057903695905', direction: 'Credit' },
            ],
          },
        }),
      }),
    );
    renderApp('/islemler/FT3');

    expect(await screen.findByRole('heading', { level: 1, name: 'Transfer' })).toBeInTheDocument();
    expect(screen.getByText('Tamamlandı').parentElement).toHaveTextContent(/^25,50 ₺/);
    expect(screen.getByRole('link', { name: '← İşlemler' })).toHaveAttribute('href', '/yonetim/islemler');
  });

  it('TransactionDetailPage_BackLink_ReturnsToListWithFilters', async () => {
    fetchMock.mockImplementation(
      routeFetch({ 'GET /api/transactions/FT20261130C8EGJ3E187': json({ data: detail }) }),
    );
    const router = createMemoryRouter(routes, {
      initialEntries: [{ pathname: '/islemler/FT20261130C8EGJ3E187', state: { from: '/hesaplar/a1?type=Transfer' } }],
    });
    render(
      <Providers>
        <AppRouter router={router} />
      </Providers>,
    );

    expect(await screen.findByRole('link', { name: '← Hareketler' })).toHaveAttribute('href', '/hesaplar/a1?type=Transfer');
  });

  it('TransactionDetailPage_OpenedDirectly_BacksToOwnAccount', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT20261130C8EGJ3E187': json({ data: detail }),
        'GET /api/accounts/me': json({ data: [account({ id: 'a1' })] }),
      }),
    );
    renderApp('/islemler/FT20261130C8EGJ3E187');

    expect(await screen.findByRole('link', { name: '← Hareketler' })).toHaveAttribute('href', '/hesaplar/a1');
  });

  it('TransactionDetailPage_Foreign404_ShowsNotFound', async () => {
    fetchMock.mockImplementation(routeFetch({}));
    renderApp('/islemler/FT-NOT-MINE');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sayfa bulunamadı' })).toBeInTheDocument();
  });
});

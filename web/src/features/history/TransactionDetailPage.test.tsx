import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

// The receipt row with this label.
function rowOf(label: string): HTMLElement {
  return screen.getByText(label, { selector: 'dt' }).parentElement!;
}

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

  it('TransactionDetailPage_ShowsReceipt', async () => {
    const user = userEvent.setup();
    const print = vi.fn();
    vi.stubGlobal('print', print);
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT20261130C8EGJ3E187': json({ data: detail }),
        'GET /api/accounts/me': json({ data: [account({ id: 'a1', name: 'Vadesiz TL' })] }),
      }),
    );
    renderApp('/islemler/FT20261130C8EGJ3E187');

    // The customer's side: an outgoing transfer, signed like the list, with its Istanbul date.
    expect(await screen.findByRole('heading', { level: 1, name: 'Giden transfer' })).toBeInTheDocument();
    const receipt = screen.getByRole('article');
    expect(within(receipt).getByText('−25,50')).toBeInTheDocument();
    expect(receipt).toHaveTextContent('30 Kasım 2026 Pazartesi · 20:53 TSİ');
    // Same minute: no separate completion row.
    expect(screen.queryByText('Tamamlanma')).not.toBeInTheDocument();
    expect(await within(receipt).findByText('Vadesiz TL')).toBeInTheDocument();
    expect(rowOf('Gönderen')).toHaveTextContent('Vadesiz TL•••• 4821');
    expect(rowOf('Alıcı hesap')).toHaveTextContent('•••• 5905');
    expect(rowOf('Açıklama')).toHaveTextContent('Akşam yemeği');
    expect(rowOf('İşlem türü')).toHaveTextContent('Transfer · giden');
    expect(rowOf('Durum')).toHaveTextContent('Tamamlandı');
    expect(rowOf('İşlem sonrası bakiye')).toHaveTextContent('22.702,80 ₺');
    expect(rowOf('İşlem no')).toHaveTextContent('FT20261130C8EGJ3E187');
    expect(within(receipt).getByRole('button', { name: 'İşlem numarasını kopyala' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('9606057903695905');
    // One side is the customer's: no separate ledger table.
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await user.click(within(receipt).getByRole('button', { name: 'Yazdır / PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(within(receipt).getByRole('link', { name: 'Hesaba dön' })).toHaveAttribute('href', '/hesaplar/a1');
  });

  it('TransactionDetailPage_Failed_ReasonAndResendAsNewTransfer', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT1': json({
          data: { ...detail, transactionNumber: 'FT1', status: 'Failed', failureReason: 'InsufficientFunds', completedAt: null, ledgerEntries: [] },
        }),
        'GET /api/accounts/me': json({ data: [account({ id: 'a1', balance: 10 })] }),
        'GET /api/accounts/lookup': json({ data: { accountNumber: '9606057903695905', maskedHolderName: 'M*** K***', currency: 'TRY', isActive: true } }),
      }),
    );
    renderApp('/islemler/FT1');

    const receipt = await screen.findByRole('article');
    expect(within(receipt).getByText(/^ ?yetersiz bakiye\.$/)).toBeInTheDocument();
    expect(rowOf('Durum')).toHaveTextContent('✕ Gerçekleşmedi');
    expect(rowOf('Bakiye')).toHaveTextContent('Değişmedi');
    // Nothing moved: no sign.
    expect(within(receipt).getByText('25,50')).toHaveAttribute('data-tone', 'muted');

    // A failed (422) transfer is final: "Yeniden gönder" starts a new transfer with the same details.
    await user.click(await within(receipt).findByRole('button', { name: 'Yeniden gönder' }));
    const dialog = await screen.findByRole('dialog', { name: 'Para gönder' });
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Vadesiz TL');
    expect(within(dialog).getByLabelText('Alıcı hesap numarası')).toHaveValue('9606 0579 0369 5905');
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('25,50');
    expect(within(dialog).getByLabelText('Açıklama (isteğe bağlı)')).toHaveValue('Akşam yemeği');
    expect(fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === 'POST')).toBe(false);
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
    // The big figure keeps its sign but stays ink.
    expect(screen.getByText('+25,50')).toHaveAttribute('data-tone', 'ink');
    expect(rowOf('Tamamlanma')).toHaveTextContent('30.11.2026 21:10 TSİ');
  });

  it('TransactionDetailPage_Admin_UnsignedTypeTitleAndBothEntries', async () => {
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
    expect(screen.getByText('25,50')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getAllByRole('link', { name: 'İşlemler' })[0]).toHaveAttribute('href', '/yonetim/islemler');
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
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

    expect(await screen.findByRole('link', { name: 'Hareketler' })).toHaveAttribute('href', '/hesaplar/a1?type=Transfer');
  });

  it('TransactionDetailPage_OpenedDirectly_BacksToOwnAccount', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/transactions/FT20261130C8EGJ3E187': json({ data: detail }),
        'GET /api/accounts/me': json({ data: [account({ id: 'a1' })] }),
      }),
    );
    renderApp('/islemler/FT20261130C8EGJ3E187');

    expect(await screen.findByRole('link', { name: 'Hareketler' })).toHaveAttribute('href', '/hesaplar/a1');
  });

  it('TransactionDetailPage_Foreign404_ShowsNotFound', async () => {
    fetchMock.mockImplementation(routeFetch({}));
    renderApp('/islemler/FT-NOT-MINE');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sayfa bulunamadı' })).toBeInTheDocument();
  });
});

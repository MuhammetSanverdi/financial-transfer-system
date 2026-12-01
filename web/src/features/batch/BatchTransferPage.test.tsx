import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

const A = '1277724360654247';
const B = '1000200030000917';
const tl = account({ id: 'a1', name: 'Vadesiz TL', balance: 1000 });

function tx(number: string, amount: number) {
  return {
    transactionId: number,
    transactionNumber: number,
    type: 'Transfer',
    status: 'Completed',
    amount,
    currency: 'TRY',
    failureReason: null,
    createdAt: '2026-12-01T09:00:00Z',
    completedAt: '2026-12-01T09:00:00Z',
  };
}

describe('BatchTransferPage', () => {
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

  function posts() {
    return fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
  }

  async function fillRows(rows: [string, string][]) {
    const user = userEvent.setup();
    // The form shows disabled while the accounts load.
    await waitFor(() => expect(screen.getByLabelText('1. alıcı hesap numarası')).toBeEnabled());
    for (let i = 0; i < rows.length; i++) {
      if (i > 0) await user.click(screen.getByRole('button', { name: 'Alıcı ekle' }));
      await user.type(screen.getByLabelText(`${i + 1}. alıcı hesap numarası`), rows[i][0]);
      await user.type(screen.getByLabelText(`${i + 1}. tutar`), rows[i][1]);
    }
    return user;
  }

  it('BatchTransferPage_DuplicateTargets_BlocksSubmit', async () => {
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [tl] }) }));
    renderApp('/toplu-transfer');

    const user = await fillRows([
      [A, '10'],
      [A, '20'],
    ]);
    // Flagged while typing, on the second occurrence only.
    expect(screen.getByLabelText('2. alıcı hesap numarası')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('1. alıcı hesap numarası')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('Bu hesap listede zaten var.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('BatchTransferPage_SeveralAccounts_PreselectsFirstSource', async () => {
    const usd = account({ id: 'a2', name: 'Dolar', currency: 'USD', accountNumber: B });
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [tl, usd] }) }));
    renderApp('/toplu-transfer');

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Vadesiz TL · •••• 4821'));
  });

  it('BatchTransferPage_TotalIsSumInCents', async () => {
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [tl] }) }));
    renderApp('/toplu-transfer');

    await fillRows([
      [A, '0,10'],
      [B, '0.20'],
    ]);

    const total = screen.getByText('Toplam').parentElement as HTMLElement;
    expect(total).toHaveTextContent('0,30 ₺');
  });

  it('BatchTransferPage_Success_ListsCreatedTransactions', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'POST /api/transactions/transfers/batch': json(
          {
            data: {
              batchId: 'b1',
              status: 'Completed',
              itemCount: 2,
              totalAmount: 30.5,
              failureReason: null,
              transactions: [tx('FT20261201BBBB0001', 10), tx('FT20261201BBBB0002', 20.5)],
            },
          },
          201,
        ),
      }),
    );
    renderApp('/toplu-transfer');

    const user = await fillRows([
      [A, '10'],
      [B, '20,50'],
    ]);
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Toplu transferi onaylayın' });
    expect(dialog).toHaveTextContent('30,50');
    expect(dialog).toHaveTextContent('969,50 ₺');
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Toplu transfer gönderildi' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Oluşturulan işlemler' });
    expect(within(list).getByRole('link', { name: 'FT20261201BBBB0002' })).toHaveAttribute('href', '/islemler/FT20261201BBBB0002');
    expect(posts()).toHaveLength(1);
    const init = posts()[0][1] as RequestInit;
    expect(new Headers(init.headers).get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(init.body as string)).toEqual({
      sourceAccountId: 'a1',
      items: [
        { targetAccountNumber: A, amount: 10 },
        { targetAccountNumber: B, amount: 20.5 },
      ],
      description: null,
    });
  });

  it('BatchTransferPage_422_ShowsBatchFailureReason', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'POST /api/transactions/transfers/batch': json(
          {
            status: 422,
            code: 'businessRule',
            title: 'The batch transfer failed; no money was moved.',
            data: {
              batchId: 'b1',
              status: 'Failed',
              itemCount: 1,
              totalAmount: 10,
              failureReason: `${A}: AccountPassive`,
              transactions: [],
            },
          },
          422,
        ),
      }),
    );
    renderApp('/toplu-transfer');

    const user = await fillRows([[A, '10']]);
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Toplu transfer gerçekleşmedi' })).toBeInTheDocument();
    expect(screen.getByText(/•••• 4247 · hesap pasif/)).toBeInTheDocument();
    expect(screen.queryByText(A)).not.toBeInTheDocument();
    expect(screen.getByLabelText('1. tutar')).toHaveValue('10');
  });

  it('BatchTransferPage_ServerRowError_ShowsUnderRow', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'POST /api/transactions/transfers/batch': json(
          { status: 400, code: 'validation', errors: { 'items[1].amount': ['Amount must not exceed 1000000.'] } },
          400,
        ),
      }),
    );
    renderApp('/toplu-transfer');

    const user = await fillRows([
      [A, '10'],
      [B, '2000000'],
    ]);
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    await waitFor(() => expect(screen.getByLabelText('2. tutar')).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Tutar en fazla 1.000.000,00 olabilir.')).toBeInTheDocument();
  });
});

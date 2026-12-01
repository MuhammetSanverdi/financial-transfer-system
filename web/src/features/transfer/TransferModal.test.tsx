import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';
import { historyPage } from '../../test/history';

const TARGET = '1277724360654247';
const tl = account({ id: 'a1', name: 'Vadesiz TL', balance: 1000 });
const usd = account({ id: 'a2', name: 'Dolar', currency: 'USD', accountNumber: '1000200030000917', balance: 50 });
const found = { accountNumber: TARGET, maskedHolderName: 'M*** K***', currency: 'TRY', isActive: true };
const created = {
  transactionId: 't1',
  transactionNumber: 'FT20261201AAAA0001',
  type: 'Transfer',
  status: 'Completed',
  amount: 250.5,
  currency: 'TRY',
  failureReason: null,
  createdAt: '2026-12-01T09:00:00Z',
  completedAt: '2026-12-01T09:00:00Z',
};

// What the overview and the account page load besides the transfer itself.
const pageRoutes = {
  'GET /api/accounts/me': json({ data: [tl, usd] }),
  'GET /api/accounts/a1': json({ data: tl }),
  'GET /api/accounts/a2': json({ data: usd }),
  'GET /api/accounts/a1/transactions': json({ data: historyPage([]) }),
  'GET /api/accounts/a2/transactions': json({ data: historyPage([]) }),
  'GET /api/reports/summary': json({ data: { currencies: [] } }),
  'GET /api/accounts/lookup': json({ data: found }),
};

describe('TransferModal', () => {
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

  const posts = () => fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
  const keyOf = (call: unknown[]) => new Headers((call[1] as RequestInit).headers).get('Idempotency-Key');
  const accountReads = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/accounts/me').length;

  async function openModal(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Para gönder' }));
    return screen.findByRole('dialog', { name: 'Para gönder' });
  }

  // Fills the form step and continues to the confirm step.
  async function fill(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, pickTl = true) {
    if (pickTl) {
      await user.click(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' }));
      await user.click(screen.getByRole('option', { name: /Vadesiz TL/ }));
    }
    await user.type(within(dialog).getByLabelText('Alıcı hesap numarası'), TARGET);
    await user.type(within(dialog).getByLabelText('Tutar'), '250,50');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
  }

  it('TransferModal_FromOverview_SendsAndReturnsFocus', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ ...pageRoutes, 'POST /api/transactions/transfers': json({ data: created }, 201) }));
    renderApp('/');

    const dialog = await openModal(user);
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveFocus();
    await fill(user, dialog);

    // The confirm step replaces the form inside the same modal.
    expect(dialog).toHaveAccessibleName('Transferi onaylayın');
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
    expect(dialog).toHaveTextContent('M*** K*** · •••• 4247');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    const reads = accountReads();
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Transfer gönderildi');
    expect(screen.getByRole('heading', { name: 'Transfer gönderildi' })).toHaveFocus();
    expect(within(dialog).getByRole('link', { name: 'Geçmişte gör' })).toHaveAttribute('href', '/islemler/FT20261201AAAA0001');
    await waitFor(() => expect(accountReads()).toBe(reads + 1));

    // The frame's icon has its own name, so the result's "Kapat" is the only one.
    expect(within(dialog).getByRole('button', { name: 'Pencereyi kapat' })).toBeInTheDocument();
    const close = within(dialog).getByRole('button', { name: 'Kapat' });
    await user.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Para gönder' })).toHaveFocus();
    expect(posts()).toHaveLength(1);
  });

  it('TransferModal_FromAccountDetail_PreselectsSource', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch(pageRoutes));
    renderApp('/hesaplar/a2');

    const dialog = await openModal(user);
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Dolar · •••• 0917');
  });

  it('TransferModal_WhileSending_CannotClose', async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const routes = routeFetch(pageRoutes);
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        await gate;
        return json({ data: created }, 201);
      }
      return routes(input, init);
    });
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(dialog).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('button', { name: 'Pencereyi kapat' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Transferi onaylayın' })).toBeInTheDocument();

    release();
    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it('TransferModal_CloseAfterUnknownOutcome_ToastsAndReopenReusesKey', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        ...pageRoutes,
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: created }, 201);
        },
      }),
    );
    renderApp('/');

    let dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));
    expect(await within(dialog).findByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();

    const reads = accountReads();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Son transferin sonucu bilinmiyor.')).toBeInTheDocument();
    expect(screen.getByText('Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Para gönder' })).toHaveFocus();
    // The transfer may have happened: balances are read again.
    await waitFor(() => expect(accountReads()).toBe(reads + 1));

    // Reopened with the same body: the same intent, so the same key.
    dialog = await openModal(user);
    expect(within(dialog).getByText('Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    await fill(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('TransferModal_ValidationError_BackToFormStep', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        ...pageRoutes,
        'POST /api/transactions/transfers': json(
          { status: 400, code: 'validation', errors: { amount: ['Amount must not exceed 1000000.'] } },
          400,
        ),
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await within(dialog).findByText('Tutar en fazla 1.000.000,00 olabilir.')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Para gönder');
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('250,50');
  });
});

import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

const TARGET = '1277724360654247';
const tl = account({ id: 'a1', name: 'Vadesiz TL', balance: 1000 });
const usd = account({ id: 'a2', name: 'Dolar', currency: 'USD', accountNumber: '1000200030000917', balance: 50 });
const found = { accountNumber: TARGET, maskedHolderName: 'M*** K***', currency: 'TRY', isActive: true };

function result(overrides: object = {}) {
  return {
    transactionId: 't1',
    transactionNumber: 'FT20261201AAAA0001',
    type: 'Transfer',
    status: 'Completed',
    amount: 250.5,
    currency: 'TRY',
    failureReason: null,
    createdAt: '2026-12-01T09:00:00Z',
    completedAt: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

describe('TransferPage', () => {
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
  const keyOf = (call: unknown[]) => new Headers((call[1] as RequestInit).headers).get('Idempotency-Key');

  async function fill(amount = '250,50') {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Alıcı hesap numarası'), TARGET);
    await user.type(screen.getByLabelText('Tutar'), amount);
    await user.type(screen.getByLabelText('Açıklama (isteğe bağlı)'), 'Kira');
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    return user;
  }

  it('TransferPage_422_ShowsReasonAndKeepsForm', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': json(
          {
            status: 422,
            code: 'businessRule',
            title: 'Insufficient funds.',
            data: result({ status: 'Failed', failureReason: 'InsufficientFunds', amount: 5000, completedAt: null }),
          },
          422,
        ),
      }),
    );
    renderApp('/transfer');

    const user = await fill('5.000');
    const dialog = screen.getByRole('alertdialog', { name: 'Transferi onaylayın' });
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
    expect(dialog).toHaveTextContent('M*** K*** · •••• 4247');
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gerçekleşmedi' })).toBeInTheDocument();
    expect(screen.getByText(/Gerçekleşmedi · yetersiz bakiye/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Geçmişte gör' })).toHaveAttribute('href', '/islemler/FT20261201AAAA0001');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    // The form keeps its values so the user can fix the amount.
    expect(screen.getByLabelText('Alıcı hesap numarası')).toHaveValue('1277 7243 6065 4247');
    expect(screen.getByLabelText('Tutar')).toHaveValue('5.000');
    expect(screen.getByLabelText('Açıklama (isteğe bağlı)')).toHaveValue('Kira');
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({
      sourceAccountId: 'a1',
      targetAccountNumber: TARGET,
      amount: 5000,
      description: 'Kira',
    });

    // A new attempt is a new intent with a new key.
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(keyOf(posts()[1])).not.toBe(keyOf(posts()[0]));
  });

  it('TransferPage_Replay_ShowsSameSuccess', async () => {
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': () => {
          attempt++;
          // First response is lost on the way back; the retry gets the stored outcome.
          if (attempt === 1) throw new TypeError('Failed to fetch');
          return new Response(JSON.stringify({ data: result() }), {
            status: 201,
            headers: { 'Content-Type': 'application/json', 'Idempotency-Replayed': 'true' },
          });
        },
      }),
    );
    renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Transferi onaylayın' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Bağlantı koptu. Tekrar denemeniz güvenli; aynı işlem ikinci kez yapılmaz.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Tekrar dene' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    expect(screen.getByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(screen.getByText('Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Geçmişte gör' })).toHaveAttribute('href', '/islemler/FT20261201AAAA0001');
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[0])).toMatch(/^[0-9a-f-]{36}$/);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('TransferPage_AccountsRefetchFails_KeepsDialogFormAndKey', async () => {
    let accountsFail = false;
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': () => (accountsFail ? json({ status: 404, title: 'x' }, 404) : json({ data: [tl] })),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    await screen.findByRole('button', { name: 'Tekrar dene' });

    // The user leaves the tab and comes back while the network is still down.
    accountsFail = true;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    expect(await screen.findByText('Hesap bilgileri yenilenemedi; bakiyeler güncel olmayabilir.')).toBeInTheDocument();
    expect(screen.getByLabelText('Tutar')).toHaveValue('250,50');
    await user.click(screen.getByRole('button', { name: 'Tekrar dene' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
    act(() => focusManager.setFocused(undefined));
  });

  it('TransferPage_CancelAfterLostResponse_ShowsNoteAndEditRevertReusesKey', async () => {
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    await user.click(await screen.findByRole('button', { name: 'Vazgeç' }));

    expect(
      screen.getByText('Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.'),
    ).toBeInTheDocument();
    // Balances may have changed: the accounts are read again.
    await waitFor(() => expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/accounts/me')).toHaveLength(2));

    // An edit that is undone is still the same intent.
    await user.type(screen.getByLabelText('Tutar'), '9{Backspace}');
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('TransferPage_DoubleClickConfirm_SendsOnceAndInvalidates', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const routes = routeFetch({
      'GET /api/accounts/me': json({ data: [tl] }),
      'GET /api/accounts/lookup': json({ data: found }),
    });
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        await gate;
        return json({ data: result() }, 201);
      }
      return routes(input, init);
    });
    renderApp('/transfer');

    const user = await fill();
    const confirm = screen.getByRole('button', { name: 'Onayla ve gönder' });
    await user.dblClick(confirm);
    expect(confirm).toBeDisabled();
    release();

    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    await waitFor(() => expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/accounts/me')).toHaveLength(2));

    await user.click(screen.getByRole('button', { name: 'Yeni transfer' }));
    expect(screen.getByLabelText('Tutar')).toHaveValue('');
  });

  it('TransferPage_ValidationError_ShowsTurkishMessageUnderField', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': json(
          { status: 400, code: 'validation', errors: { amount: ['Amount must not exceed 1000000.'] } },
          400,
        ),
      }),
    );
    renderApp('/transfer');

    const user = await fill('2000000');
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByText('Tutar en fazla 1.000.000,00 olabilir.')).toBeInTheDocument();
    expect(screen.getByLabelText('Tutar')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('TransferPage_InvalidAmount_ShowsMessageWithoutDialog', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
      }),
    );
    renderApp('/transfer');

    await fill('12,345');

    expect(screen.getByText('En fazla 2 ondalık basamak.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('TransferPage_FromQuery_PreselectsSourceAndWarnsOnCurrencyMismatch', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl, usd] }),
        'GET /api/accounts/lookup': (_init, url) => {
          expect(new URL(url, 'http://x').searchParams.get('accountNumber')).toBe(TARGET);
          return json({ data: { ...found, isActive: false } });
        },
      }),
    );
    renderApp('/transfer?from=a2');

    const user = userEvent.setup();
    expect(await screen.findByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Dolar · •••• 0917');
    await user.type(screen.getByLabelText('Alıcı hesap numarası'), TARGET);

    const recipient = await screen.findByText('M*** K*** · TL hesabı');
    expect(recipient.closest('p')).toHaveTextContent('pasif');
    expect(screen.getByText('Alıcı hesap pasif; transfer gerçekleşmeyebilir.')).toBeInTheDocument();
    expect(screen.getByText(/Para birimi farklı: alıcı TL, gönderen USD/)).toBeInTheDocument();
  });

  it('TransferPage_Success_ShowsReceiptWithRecipientAndNewBalance', async () => {
    let sent = false;
    fetchMock.mockImplementation(
      routeFetch({
        // The server's balance after the transfer is what the receipt shows.
        'GET /api/accounts/me': () => json({ data: [{ ...tl, balance: sent ? 749.5 : 1000 }] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': () => {
          sent = true;
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    const row = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement;
    expect(row('Alıcı')).toHaveTextContent('M*** K*** · •••• 4247');
    expect(row('Gönderen')).toHaveTextContent('Vadesiz TL · •••• 4821');
    expect(row('Açıklama')).toHaveTextContent('Kira');
    expect(row('Tarih')).toHaveTextContent('01.12.2026 12:00 TSİ');
    await waitFor(() => expect(row('Yeni bakiye')).toHaveTextContent('749,50 ₺'));
    expect(screen.getByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'İşlem numarasını kopyala' })).toBeInTheDocument();
  });

  it('TransferPage_Failed_ReceiptShowsReasonWithoutNewBalance', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': json(
          { status: 422, code: 'businessRule', title: 'x', data: result({ status: 'Failed', failureReason: 'InsufficientFunds' }) },
          422,
        ),
      }),
    );
    renderApp('/transfer');

    const user = await fill('5.000');
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));

    expect(await screen.findByRole('heading', { name: 'Transfer gerçekleşmedi' })).toBeInTheDocument();
    expect(screen.getByText(/Gerçekleşmedi · yetersiz bakiye/)).toBeInTheDocument();
    expect(screen.getByText('Alıcı', { selector: 'dt' }).parentElement).toHaveTextContent('M*** K*** · •••• 4247');
    expect(screen.queryByText('Yeni bakiye')).not.toBeInTheDocument();
    expect(screen.getByText('FT20261201AAAA0001')).toBeInTheDocument();
  });

  it('TransferPage_AmountAboveBalance_WarnsButStillConfirms', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
      }),
    );
    renderApp('/transfer');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Tutar'), '1.000,01');
    expect(screen.getByText('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Tutar'));
    await user.type(screen.getByLabelText('Tutar'), '1.000');
    expect(screen.queryByText('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Tutar'));
    await fill('5.000');
    const dialog = screen.getByRole('alertdialog', { name: 'Transferi onaylayın' });
    expect(dialog).toHaveTextContent('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.');
    // A real minus sign, not a hyphen.
    expect(within(dialog).getByText('İşlem sonrası bakiye').parentElement).toHaveTextContent('−4.000,00 ₺');
    expect(within(dialog).getByRole('button', { name: 'Onayla ve gönder' })).toBeEnabled();
  });

  it('TransferPage_ReopenAfterSuccess_ShowsFreshForm', async () => {
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': json({ data: result() }, 201),
      }),
    );
    const router = renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();

    // The menu link to the same page.
    await act(() => router.navigate('/transfer'));
    expect(screen.queryByRole('heading', { name: 'Transfer gönderildi' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tutar')).toHaveValue('');
    expect(screen.getByLabelText('Alıcı hesap numarası')).toHaveValue('');

    // The fresh form is a new intent with a new key.
    await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(keyOf(posts()[1])).not.toBe(keyOf(posts()[0]));
  });

  it('TransferPage_ReopenAfterUnknownOutcome_KeepsFormAndKey', async () => {
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [tl] }),
        'GET /api/accounts/lookup': json({ data: found }),
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    const router = renderApp('/transfer');

    const user = await fill();
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    await user.click(await screen.findByRole('button', { name: 'Vazgeç' }));

    await act(() => router.navigate('/transfer'));
    expect(screen.getByText('Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    expect(screen.getByLabelText('Tutar')).toHaveValue('250,50');
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(screen.getByRole('button', { name: 'Onayla ve gönder' }));
    expect(await screen.findByRole('heading', { name: 'Transfer gönderildi' })).toBeInTheDocument();
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('TransferPage_NoActiveAccount_ShowsEmptyState', async () => {
    fetchMock.mockImplementation(
      routeFetch({ 'GET /api/accounts/me': json({ data: [account({ status: 'Passive' })] }) }),
    );
    renderApp('/transfer');

    expect(await screen.findByText('Gönderebileceğiniz aktif hesap yok.')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

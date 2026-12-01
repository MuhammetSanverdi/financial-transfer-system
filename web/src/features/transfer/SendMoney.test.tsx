import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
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

const failed422 = (overrides: object = {}) =>
  json(
    {
      status: 422,
      code: 'businessRule',
      title: 'Insufficient funds.',
      data: result({ status: 'Failed', failureReason: 'InsufficientFunds', amount: 5000, completedAt: null, ...overrides }),
    },
    422,
  );

// What the pages behind the modal load besides the transfer itself.
const pageRoutes = {
  'GET /api/accounts/me': json({ data: [tl, usd] }),
  'GET /api/accounts/a1': json({ data: tl }),
  'GET /api/accounts/a2': json({ data: usd }),
  'GET /api/accounts/a1/transactions': json({ data: historyPage([]) }),
  'GET /api/accounts/a2/transactions': json({ data: historyPage([]) }),
  'GET /api/reports/summary': json({ data: { currencies: [] } }),
  'GET /api/accounts/lookup': json({ data: found }),
};
// One TL account: the source is preselected.
const oneAccount = { ...pageRoutes, 'GET /api/accounts/me': json({ data: [tl] }) };

type User = ReturnType<typeof userEvent.setup>;

describe('SendMoney', () => {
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
  const pageButton = () => within(screen.getByRole('main', { hidden: true })).findByRole('button', { name: 'Para gönder' });
  const menuButton = () =>
    within(screen.getByRole('navigation', { name: 'Ana gezinme' })).getByRole('button', { name: 'Para gönder' });

  // Opens the modal with the page's own "Para gönder" button.
  async function openModal(user: User) {
    await user.click(await pageButton());
    const dialog = await screen.findByRole('dialog', { name: 'Para gönder' });
    // It may open while the accounts load: the form shows disabled until then.
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toBeEnabled());
    return dialog;
  }

  // Fills the form step and continues to the confirm step.
  async function fill(user: User, dialog: HTMLElement, { pick = false, amount = '250,50', description = '' } = {}) {
    if (pick) {
      await user.click(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' }));
      await user.click(screen.getByRole('option', { name: /Vadesiz TL/ }));
    }
    // The form shows disabled while the accounts load.
    await waitFor(() => expect(within(dialog).getByLabelText('Alıcı hesap numarası')).toBeEnabled());
    await user.type(within(dialog).getByLabelText('Alıcı hesap numarası'), TARGET);
    await user.type(within(dialog).getByLabelText('Tutar'), amount);
    if (description) await user.type(within(dialog).getByLabelText('Açıklama (isteğe bağlı)'), description);
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
  }

  const confirmButton = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Onayla ve gönder' });

  it('SendMoney_FromOverview_SendsAndReturnsFocus', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ ...pageRoutes, 'POST /api/transactions/transfers': json({ data: result() }, 201) }));
    renderApp('/');

    const dialog = await openModal(user);
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveFocus();
    await fill(user, dialog, { pick: true });

    // The confirm step replaces the form inside the same modal.
    expect(dialog).toHaveAccessibleName('Transferi onaylayın');
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
    expect(dialog).toHaveTextContent('M*** K*** · •••• 4247');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    const reads = accountReads();
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Transfer gönderildi');
    expect(screen.getByRole('heading', { name: 'Transfer gönderildi' })).toHaveFocus();
    expect(within(dialog).getByRole('link', { name: 'Dekontu gör' })).toHaveAttribute('href', '/islemler/FT20261201AAAA0001');
    await waitFor(() => expect(accountReads()).toBe(reads + 1));

    // The frame's icon has its own name, so the result's "Kapat" is the only one.
    expect(within(dialog).getByRole('button', { name: 'Pencereyi kapat' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Kapat' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await pageButton()).toHaveFocus();
    expect(posts()).toHaveLength(1);
  });

  it('SendMoney_MenuItem_OpensModalOnAnyPage', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch(pageRoutes));
    const router = renderApp('/raporlar');

    const item = menuButton();
    // An action, not a page: never marked current.
    expect(item).not.toHaveAttribute('aria-current');
    expect(item).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(item);

    expect(await screen.findByRole('dialog', { name: 'Para gönder' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/raporlar');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();
  });

  it('SendMoney_FromAccountDetail_PreselectsSourceAndWarnsOnCurrencyMismatch', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        ...pageRoutes,
        'GET /api/accounts/lookup': (_init, url) => {
          expect(new URL(url, 'http://x').searchParams.get('accountNumber')).toBe(TARGET);
          return json({ data: { ...found, isActive: false } });
        },
      }),
    );
    renderApp('/hesaplar/a2');

    const dialog = await openModal(user);
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Dolar · •••• 0917');
    await user.type(within(dialog).getByLabelText('Alıcı hesap numarası'), TARGET);

    const recipient = await within(dialog).findByText('M*** K*** · TL hesabı');
    expect(recipient.closest('p')).toHaveTextContent('pasif');
    expect(within(dialog).getByText('Alıcı hesap pasif; transfer gerçekleşmeyebilir.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Para birimi farklı: alıcı TL, gönderen USD/)).toBeInTheDocument();
  });

  it.each([
    ['/transfer?from=a2', 'Dolar · •••• 0917'],
    // Not an own account: nothing is preselected.
    ['/transfer?from=zz', 'Hesap seçin'],
    ['/transfer', 'Hesap seçin'],
  ])('SendMoney_OldTransferUrl_RedirectsHomeWithModal_%s', async (path, source) => {
    fetchMock.mockImplementation(routeFetch(pageRoutes));
    const router = renderApp(path);

    // Inside the modal, enabled once the accounts are in.
    const combobox = await screen.findByRole('combobox', { name: 'Gönderen hesap' });
    expect(combobox.closest('[role="dialog"]')).toHaveAccessibleName('Para gönder');
    await waitFor(() => expect(combobox).toBeEnabled());
    expect(combobox).toHaveTextContent(source);
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('heading', { level: 1, name: 'Özet', hidden: true })).toBeInTheDocument();
  });

  it('SendMoney_OldTransferUrl_AdminGetsNotFound', async () => {
    signIn('Admin');
    renderApp('/transfer');

    expect(await screen.findByRole('heading', { name: 'Sayfa bulunamadı' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('SendMoney_WhileSending_CannotClose', async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const routes = routeFetch(oneAccount);
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        await gate;
        return json({ data: result() }, 201);
      }
      return routes(input, init);
    });
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    // A double click still sends once.
    await user.dblClick(confirmButton(dialog));

    expect(dialog).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('button', { name: 'Pencereyi kapat' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Transferi onaylayın' })).toBeInTheDocument();

    release();
    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it('SendMoney_UnknownOutcome_CloseNavigateReopen_RestoresDraftAndSameKey', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        ...pageRoutes,
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    const router = renderApp('/');

    let dialog = await openModal(user);
    await fill(user, dialog, { pick: true, description: 'Kira' });
    await user.click(confirmButton(dialog));
    expect(await within(dialog).findByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();

    const reads = accountReads();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Son transferin sonucu bilinmiyor.')).toBeInTheDocument();
    expect(screen.getByText('Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    expect(await pageButton()).toHaveFocus();
    // The transfer may have happened: balances are read again.
    await waitFor(() => expect(accountReads()).toBe(reads + 1));

    // Another page whose button preselects another account: the draft and intent live in the shell,
    // so the form comes back exactly as sent (source included) and goes out under the same key.
    await act(() => router.navigate('/hesaplar/a2'));
    dialog = await openModal(user);
    expect(within(dialog).getByText('Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toHaveTextContent('Vadesiz TL');
    expect(within(dialog).getByLabelText('Alıcı hesap numarası')).toHaveValue('1277 7243 6065 4247');
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('250,50');
    expect(within(dialog).getByLabelText('Açıklama (isteğe bağlı)')).toHaveValue('Kira');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('SendMoney_LostResponseRetry_ShowsReplayedSuccessUnderSameKey', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        ...oneAccount,
        'POST /api/transactions/transfers': () => {
          // First response is lost on the way back; the retry gets the stored outcome.
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return new Response(JSON.stringify({ data: result() }), {
            status: 201,
            headers: { 'Content-Type': 'application/json', 'Idempotency-Replayed': 'true' },
          });
        },
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Bağlantı koptu. Tekrar denemeniz güvenli; aynı işlem ikinci kez yapılmaz.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Tekrar dene' }));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(within(dialog).getByText('Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.')).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[0])).toMatch(/^[0-9a-f-]{36}$/);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('SendMoney_AccountsRefetchFails_KeepsFlowAndKey', async () => {
    const user = userEvent.setup();
    let accountsFail = false;
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        ...oneAccount,
        'GET /api/accounts/me': () => (accountsFail ? json({ status: 404, title: 'x' }, 404) : json({ data: [tl] })),
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    await within(dialog).findByRole('button', { name: 'Tekrar dene' });

    // The user leaves the tab and comes back while the network is still down.
    accountsFail = true;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(accountReads()).toBeGreaterThan(1));
    await user.click(within(dialog).getByRole('button', { name: 'Tekrar dene' }));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
    act(() => focusManager.setFocused(undefined));
  });

  it('SendMoney_CancelAfterLostResponse_ShowsNoteAndEditRevertReusesKey', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    fetchMock.mockImplementation(
      routeFetch({
        ...oneAccount,
        'POST /api/transactions/transfers': () => {
          if (++attempt === 1) throw new TypeError('Failed to fetch');
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    await user.click(await within(dialog).findByRole('button', { name: 'Vazgeç' }));

    expect(within(dialog).getByText('Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('250,50');

    // An edit that is undone is still the same intent.
    await user.type(within(dialog).getByLabelText('Tutar'), '9{Backspace}');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    expect(keyOf(posts()[1])).toBe(keyOf(posts()[0]));
  });

  it('SendMoney_422_ShowsReasonAndEditKeepsFormWithNewKey', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ ...oneAccount, 'POST /api/transactions/transfers': failed422() }));
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog, { amount: '5.000', description: 'Kira' });
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText(/^ ?yetersiz bakiye\.$/)).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Transfer gerçekleşmedi');
    expect(within(dialog).getByText('Alıcı', { selector: 'dt' }).parentElement).toHaveTextContent('M*** K*** · •••• 4247');
    expect(within(dialog).queryByText('Yeni bakiye')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Dekontu gör' })).toHaveAttribute('href', '/islemler/FT20261201AAAA0001');
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({
      sourceAccountId: 'a1',
      targetAccountNumber: TARGET,
      amount: 5000,
      description: 'Kira',
    });

    // "Düzenle" goes back to the filled form; another attempt is a new intent with a new key.
    await user.click(within(dialog).getByRole('button', { name: 'Düzenle' }));
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('5.000');
    expect(within(dialog).getByLabelText('Açıklama (isteğe bağlı)')).toHaveValue('Kira');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    await user.click(confirmButton(dialog));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(keyOf(posts()[1])).not.toBe(keyOf(posts()[0]));
  });

  it('SendMoney_Success_ShowsReceiptWithRecipientAndNewBalance', async () => {
    const user = userEvent.setup();
    let sent = false;
    fetchMock.mockImplementation(
      routeFetch({
        ...oneAccount,
        // The server's balance after the transfer is what the receipt shows.
        'GET /api/accounts/me': () => json({ data: [{ ...tl, balance: sent ? 749.5 : 1000 }] }),
        'POST /api/transactions/transfers': () => {
          sent = true;
          return json({ data: result() }, 201);
        },
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog, { description: 'Kira' });
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText('FT20261201AAAA0001')).toBeInTheDocument();
    const row = (label: string) => within(dialog).getByText(label, { selector: 'dt' }).parentElement;
    expect(row('Alıcı')).toHaveTextContent('M*** K*** · •••• 4247');
    expect(row('Gönderen')).toHaveTextContent('Vadesiz TL · •••• 4821');
    expect(row('Açıklama')).toHaveTextContent('Kira');
    expect(row('Tarih')).toHaveTextContent('01.12.2026 12:00 TSİ');
    await waitFor(() => expect(row('Yeni bakiye')).toHaveTextContent('749,50 ₺'));
    expect(within(dialog).getByRole('button', { name: 'İşlem numarasını kopyala' })).toBeInTheDocument();
  });

  it('SendMoney_HistoryLink_ClosesModalAndNavigates', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ ...oneAccount, 'POST /api/transactions/transfers': json({ data: result() }, 201) }));
    const router = renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    await user.click(await within(dialog).findByRole('link', { name: 'Dekontu gör' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/islemler/FT20261201AAAA0001'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('SendMoney_ReopenAfterSuccess_ShowsFreshFormAndNewKey', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ ...oneAccount, 'POST /api/transactions/transfers': json({ data: result() }, 201) }));
    renderApp('/');

    let dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    await user.click(await within(dialog).findByRole('button', { name: 'Kapat' }));

    dialog = await openModal(user);
    expect(dialog).toHaveAccessibleName('Para gönder');
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('');
    expect(within(dialog).getByLabelText('Alıcı hesap numarası')).toHaveValue('');
    expect(within(dialog).queryByText(/sonucu bilinmiyor/)).not.toBeInTheDocument();

    // The same body again is a new intent: the last one was answered.
    await fill(user, dialog);
    await user.click(confirmButton(dialog));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(keyOf(posts()[1])).not.toBe(keyOf(posts()[0]));
  });

  it('SendMoney_ValidationError_BackToFormStep', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        ...oneAccount,
        'POST /api/transactions/transfers': json(
          { status: 400, code: 'validation', errors: { amount: ['Amount must not exceed 1000000.'] } },
          400,
        ),
      }),
    );
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog);
    await user.click(confirmButton(dialog));

    expect(await within(dialog).findByText('Tutar en fazla 1.000.000,00 olabilir.')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Para gönder');
    expect(within(dialog).getByLabelText('Tutar')).toHaveValue('250,50');
    expect(within(dialog).getByLabelText('Tutar')).toHaveAttribute('aria-invalid', 'true');
  });

  it('SendMoney_InvalidAmount_StaysOnFormStep', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch(oneAccount));
    renderApp('/');

    const dialog = await openModal(user);
    await fill(user, dialog, { amount: '12,345' });

    expect(within(dialog).getByText('En fazla 2 ondalık basamak.')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleName('Para gönder');
  });

  it('SendMoney_AmountAboveBalance_WarnsButStillConfirms', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch(oneAccount));
    renderApp('/');

    const dialog = await openModal(user);
    const amount = within(dialog).getByLabelText('Tutar');
    await user.type(amount, '1.000,01');
    expect(within(dialog).getByText('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.')).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '1.000');
    expect(within(dialog).queryByText('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.')).not.toBeInTheDocument();

    await user.clear(amount);
    await fill(user, dialog, { amount: '5.000' });
    expect(dialog).toHaveAccessibleName('Transferi onaylayın');
    expect(dialog).toHaveTextContent('Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.');
    // A real minus sign, not a hyphen.
    expect(within(dialog).getByText('İşlem sonrası bakiye').parentElement).toHaveTextContent('−4.000,00 ₺');
    expect(confirmButton(dialog)).toBeEnabled();
  });

  it('SendMoney_NoActiveAccount_ShowsEmptyStateAndLinkCloses', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({ ...pageRoutes, 'GET /api/accounts/me': json({ data: [account({ status: 'Passive' })] }) }),
    );
    const router = renderApp('/raporlar');

    await user.click(menuButton());
    const dialog = await screen.findByRole('dialog', { name: 'Para gönder' });
    expect(await within(dialog).findByText('Gönderebileceğiniz aktif hesap yok.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('link', { name: 'Hesaplarım' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/hesaplar'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('SendMoney_Resend_AfterUnknownOutcome_KeepsPendingDraft', async () => {
    const user = userEvent.setup();
    const oldFailed = {
      ...result({ transactionNumber: 'FT-OLD', status: 'Failed', failureReason: 'InsufficientFunds', amount: 99, completedAt: null }),
      description: 'Eski',
      sourceAccountNumber: tl.accountNumber,
      targetAccountNumber: TARGET,
      batchId: null,
      ledgerEntries: [],
    };
    fetchMock.mockImplementation(
      routeFetch({
        ...pageRoutes,
        'GET /api/transactions/FT-OLD': json({ data: oldFailed }),
        'POST /api/transactions/transfers': () => {
          throw new TypeError('Failed to fetch');
        },
      }),
    );
    const router = renderApp('/');

    // A lost response leaves an unknown outcome behind.
    const dialog = await openModal(user);
    await fill(user, dialog, { pick: true, description: 'Kira' });
    await user.click(confirmButton(dialog));
    await within(dialog).findByRole('button', { name: 'Tekrar dene' });
    await user.keyboard('{Escape}');

    // "Yeniden gönder" on another, failed receipt must not replace that draft: it may still go out under its key.
    await act(() => router.navigate('/islemler/FT-OLD'));
    await user.click(await screen.findByRole('button', { name: 'Yeniden gönder' }));
    const reopened = await screen.findByRole('dialog', { name: 'Para gönder' });
    expect(within(reopened).getByText(/sonucu bilinmiyor/)).toBeInTheDocument();
    expect(within(reopened).getByLabelText('Tutar')).toHaveValue('250,50');
    expect(within(reopened).getByLabelText('Açıklama (isteğe bağlı)')).toHaveValue('Kira');
  });
});

describe('SendMoney own accounts', () => {
  const small = account({ id: 'a3', name: 'Birikim', accountNumber: '1000200030005551', balance: 20 });
  const big = account({ id: 'a4', name: 'Kasa', accountNumber: '1000200030007771', balance: 500 });
  const closed = account({ id: 'a5', name: 'Kapalı TL', accountNumber: '1000200030006666', status: 'Passive' });
  let fetchMock: ReturnType<typeof vi.fn>;
  const posts = () => fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');

  function setup(mine: unknown[]) {
    fetchMock = vi.fn(
      routeFetch({
        ...pageRoutes,
        'GET /api/accounts/me': json({ data: mine }),
        'GET /api/accounts/a3/transactions': json({ data: historyPage([]) }),
        'GET /api/accounts/a4/transactions': json({ data: historyPage([]) }),
        'GET /api/accounts/lookup': json({ data: { ...found, accountNumber: small.accountNumber, maskedHolderName: 'A*** Y***' } }),
        'POST /api/transactions/transfers': json({ data: result() }, 201),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    signIn('Customer');
  }
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  async function open(user: User) {
    renderApp('/raporlar');
    await user.click(within(screen.getByRole('navigation', { name: 'Ana gezinme' })).getByRole('button', { name: 'Para gönder' }));
    const dialog = await screen.findByRole('dialog', { name: 'Para gönder' });
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' })).toBeEnabled());
    return dialog;
  }

  async function pickSource(user: User, dialog: HTMLElement, name: RegExp) {
    await user.click(within(dialog).getByRole('combobox', { name: 'Gönderen hesap' }));
    await user.click(screen.getByRole('option', { name }));
  }

  it('SendMoney_OwnAccounts_ShowsOtherActiveSameCurrencySorted', async () => {
    const user = userEvent.setup();
    setup([tl, usd, small, closed, big]);
    const dialog = await open(user);
    // No source yet: nothing to match.
    expect(within(dialog).queryByRole('group', { name: 'Hesaplarım' })).not.toBeInTheDocument();

    await pickSource(user, dialog, /Vadesiz TL/);
    const own = within(dialog).getByRole('group', { name: 'Hesaplarım' });
    const chips = within(own).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual(['Kasa •••• 7771', 'Birikim •••• 5551']);
    expect(chips[0]).toHaveAttribute('aria-pressed', 'false');

    // Another source: the list follows and never offers the source itself.
    await pickSource(user, dialog, /Birikim/);
    expect(within(within(dialog).getByRole('group', { name: 'Hesaplarım' })).getAllByRole('button').map((c) => c.textContent)).toEqual([
      'Vadesiz TL •••• 4821',
      'Kasa •••• 7771',
    ]);
  });

  it('SendMoney_OwnAccounts_HiddenWhenNoOtherSameCurrency', async () => {
    const user = userEvent.setup();
    setup([tl, usd, closed]);
    const dialog = await open(user);
    await pickSource(user, dialog, /Vadesiz TL/);
    expect(within(dialog).queryByRole('group', { name: 'Hesaplarım' })).not.toBeInTheDocument();
    await pickSource(user, dialog, /Dolar/);
    expect(within(dialog).queryByRole('group', { name: 'Hesaplarım' })).not.toBeInTheDocument();
  });

  it('SendMoney_OwnAccounts_PickFillsRecipientAndSendsIt', async () => {
    const user = userEvent.setup();
    setup([tl, small]);
    const dialog = await open(user);
    await pickSource(user, dialog, /Vadesiz TL/);
    const chip = within(within(dialog).getByRole('group', { name: 'Hesaplarım' })).getByRole('button', { name: /Birikim/ });
    await user.click(chip);

    expect(within(dialog).getByLabelText('Alıcı hesap numarası')).toHaveValue('1000 2000 3000 5551');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(await within(dialog).findByText(/A\*\*\* Y\*\*\*/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Tutar'), '100');
    await user.click(within(dialog).getByRole('button', { name: 'Devam et' }));
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({
      sourceAccountId: 'a1',
      targetAccountNumber: '1000200030005551',
      amount: 100,
      description: null,
    });
  });
});

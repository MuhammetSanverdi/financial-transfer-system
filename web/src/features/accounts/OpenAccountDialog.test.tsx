import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

const existing = account({ id: 'a1', name: 'Vadesiz TL', balance: 1250.5 });
const created = account({ id: 'a2', name: 'Dolar hesabı', currency: 'USD', accountNumber: '1000200030000917' });

describe('OpenAccountDialog', () => {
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

  it('OpenAccountDialog_Submit_InvalidatesAccounts', async () => {
    const user = userEvent.setup();
    let list = [existing];
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': () => json({ data: list }),
        'POST /api/accounts': () => {
          list = [existing, created];
          return json({ data: created }, 201);
        },
      }),
    );
    renderApp('/hesaplar');

    await user.click(await screen.findByRole('button', { name: 'Hesap aç' }));
    const dialog = screen.getByRole('dialog', { name: 'Hesap aç' });
    await user.type(within(dialog).getByLabelText('Hesap adı'), '  Dolar hesabı ');
    await user.click(within(dialog).getByRole('combobox', { name: 'Para birimi' }));
    await user.click(screen.getByRole('option', { name: /ABD doları/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Hesap aç' }));

    expect(await screen.findByRole('link', { name: 'Dolar hesabı' })).toHaveAttribute('href', '/hesaplar/a2');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Hesap açıldı')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({ name: 'Dolar hesabı', currency: 'USD' });
    expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/accounts/me')).toHaveLength(2);
  });

  it('OpenAccountDialog_EmptyName_ShowsMessageWithoutRequest', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ 'GET /api/accounts/me': json({ data: [existing] }) }));
    renderApp('/hesaplar');

    await user.click(await screen.findByRole('button', { name: 'Hesap aç' }));
    const dialog = screen.getByRole('dialog', { name: 'Hesap aç' });
    await user.type(within(dialog).getByLabelText('Hesap adı'), '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Hesap aç' }));

    expect(within(dialog).getByText('Hesap adı 1–100 karakter olmalı.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Hesap adı')).toHaveAttribute('aria-invalid', 'true');
    expect(posts()).toHaveLength(0);
  });

  it('OpenAccountDialog_EnterThenClick_SendsOnce', async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        await gate;
        return json({ data: created }, 201);
      }
      return routeFetch({ 'GET /api/accounts/me': json({ data: [existing] }) })(input, init);
    });
    renderApp('/hesaplar');

    await user.click(await screen.findByRole('button', { name: 'Hesap aç' }));
    const dialog = screen.getByRole('dialog', { name: 'Hesap aç' });
    await user.type(within(dialog).getByLabelText('Hesap adı'), 'Birikim{Enter}');
    const confirm = within(dialog).getByRole('button', { name: 'Hesap aç' });
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    release();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posts()).toHaveLength(1);
  });

  it('OpenAccountDialog_ServerError_KeepsDialogAndShowsToast', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/accounts/me': json({ data: [existing] }),
        'POST /api/accounts': json({ status: 500, title: 'An unexpected error occurred.' }, 500),
      }),
    );
    renderApp('/hesaplar');

    await user.click(await screen.findByRole('button', { name: 'Hesap aç' }));
    const dialog = screen.getByRole('dialog', { name: 'Hesap aç' });
    await user.type(within(dialog).getByLabelText('Hesap adı'), 'Birikim');
    await user.click(within(dialog).getByRole('button', { name: 'Hesap aç' }));

    expect(await screen.findByText('Sunucuda bir sorun oluştu.')).toBeInTheDocument();
    expect(screen.queryByText(/unexpected/)).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Hesap aç' })).toBeInTheDocument();
  });
});

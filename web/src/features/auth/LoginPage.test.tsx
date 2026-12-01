import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { json, loginResponse, renderApp } from '../../test/auth';

async function submit(email = 'ayse@ft.local', password = 'Sifre123!') {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('E-posta'), email);
  await user.type(screen.getByLabelText('Şifre'), password);
  await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
}

describe('LoginPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('LoginPage_InvalidCredentials_ShowsMessage', async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 401, title: 'Unauthorized', code: 'unauthorized' }, 401));
    renderApp('/giris');

    await submit();

    expect(await screen.findByText('E-posta veya şifre hatalı.')).toHaveAttribute('role', 'alert');
    expect(session.getAccessToken()).toBeNull();
  });

  it('LoginPage_RateLimited_ShowsMessage', async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 429, title: 'Too many' }, 429));
    renderApp('/giris');

    await submit();

    expect(await screen.findByText('Çok fazla deneme. Biraz sonra tekrar deneyin.')).toHaveAttribute('role', 'alert');
  });

  it('LoginPage_EnglishFieldError_ShownInTurkish', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ status: 400, title: 'Validation failed.', errors: { email: ['Email is not a valid email address.'] } }, 400),
    );
    renderApp('/giris');

    await submit('demo1');

    expect(await screen.findByText('Geçerli bir e-posta adresi girin.')).toBeInTheDocument();
    expect(screen.queryByText(/valid email/)).not.toBeInTheDocument();
  });

  it('LoginPage_ServerError_ShowsTurkishText', async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 500, title: 'An unexpected error occurred.' }, 500));
    renderApp('/giris');

    await submit();

    expect(await screen.findByText('Sunucuda bir sorun oluştu.')).toHaveAttribute('role', 'alert');
  });

  it('LoginPage_Success_NavigatesToNext', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: loginResponse('Customer') }));
    const router = renderApp('/giris?next=%2Fhesaplar');

    await submit();

    expect(await screen.findByRole('heading', { name: 'Hesaplarım' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/hesaplar');
    expect(session.getAccessToken()).toBe('token-Customer');
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/auth/login');
    expect(JSON.parse(init.body as string)).toEqual({ email: 'ayse@ft.local', password: 'Sifre123!' });
  });

  it('LoginPage_ForeignNext_GoesToRoleHome', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: loginResponse('Admin') }));
    const router = renderApp('/giris?next=%2F%2Fevil.example');

    await submit('admin@ft.local');

    await screen.findByRole('heading', { name: 'İşlemler' });
    expect(router.state.location.pathname).toBe('/yonetim/islemler');
  });

  it('LoginPage_MustChangePassword_GoesToChangePassword', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: loginResponse('Customer', true) }));
    const router = renderApp('/giris?next=%2Ftoplu-transfer');

    await submit();

    await screen.findByRole('heading', { name: 'Şifre değiştir' });
    expect(router.state.location.pathname).toBe('/sifre-degistir');
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe('/toplu-transfer');
  });

  it('LoginPage_EmptyFields_ShowsFieldErrorsWithoutRequest', async () => {
    const user = userEvent.setup();
    renderApp('/giris');

    await user.click(await screen.findByRole('button', { name: 'Giriş yap' }));

    expect(screen.getByText('E-posta adresinizi girin.')).toBeInTheDocument();
    expect(screen.getByText('Şifrenizi girin.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

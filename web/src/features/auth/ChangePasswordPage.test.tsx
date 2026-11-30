import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { json, loginResponse, renderApp, signIn } from '../../test/auth';

async function fill(current: string, next: string, repeat: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Mevcut şifre'), current);
  await user.type(screen.getByLabelText('Yeni şifre'), next);
  await user.type(screen.getByLabelText('Yeni şifre (tekrar)'), repeat);
  await user.click(screen.getByRole('button', { name: 'Şifreyi değiştir' }));
}

describe('ChangePasswordPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('ChangePassword_Mismatch_ShowsMessageWithoutRequest', async () => {
    signIn('Customer', true);
    renderApp('/sifre-degistir');

    await fill('Gecici123!', 'Yeni1234!', 'Yeni1234?');

    expect(screen.getByText('Şifreler eşleşmiyor.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ChangePassword_TooShort_ShowsMessageWithoutRequest', async () => {
    signIn('Customer', true);
    renderApp('/sifre-degistir');

    await fill('Gecici123!', 'Ab1!', 'Ab1!');

    expect(screen.getByText('Yeni şifre en az 8 karakter olmalı.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ChangePassword_ServerFieldErrors_ShownUnderFields', async () => {
    signIn('Customer', true);
    fetchMock.mockResolvedValueOnce(
      json({ status: 400, title: 'Doğrulama hatası', errors: { currentPassword: ['Mevcut şifre hatalı.'] } }, 400),
    );
    renderApp('/sifre-degistir');

    await fill('Yanlis123!', 'Yeni1234!', 'Yeni1234!');

    expect(await screen.findByText('Mevcut şifre hatalı.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mevcut şifre')).toHaveAttribute('aria-invalid', 'true');
  });

  it('ChangePassword_Success_StoresTokensAndContinuesToNext', async () => {
    signIn('Customer', true);
    fetchMock.mockResolvedValueOnce(json({ data: { ...loginResponse('Customer'), accessToken: 'fresh' } }));
    const router = renderApp('/sifre-degistir?next=%2Ftransfer');

    await fill('Gecici123!', 'Yeni1234!', 'Yeni1234!');

    await screen.findByRole('heading', { name: 'Transfer' });
    expect(router.state.location.pathname).toBe('/transfer');
    expect(session.getAccessToken()).toBe('fresh');
    expect(session.mustChangePassword()).toBe(false);
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/auth/change-password');
    expect(JSON.parse(init.body as string)).toEqual({ currentPassword: 'Gecici123!', newPassword: 'Yeni1234!' });
  });
});

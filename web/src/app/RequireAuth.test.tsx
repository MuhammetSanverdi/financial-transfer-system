import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { session } from '../api/session';
import { renderApp, signIn } from '../test/auth';

describe('RequireAuth', () => {
  afterEach(() => session.clear());

  it('RequireAuth_NoSession_RedirectsToLoginWithNext', async () => {
    const router = renderApp('/hesaplar?sirala=yeni');

    expect(await screen.findByRole('heading', { name: 'Giriş yapın' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/giris');
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe('/hesaplar?sirala=yeni');
  });

  it('RequireAuth_MustChangePassword_RedirectsToChangePassword', async () => {
    signIn('Customer', true);
    const router = renderApp('/toplu-transfer');

    expect(await screen.findByRole('heading', { name: 'Şifre değiştir' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sifre-degistir');
    // No menu while the password change is pending.
    expect(screen.queryByRole('navigation', { name: 'Ana gezinme' })).not.toBeInTheDocument();
  });

  it('RequireAuth_CustomerOnAdminRoute_ShowsNotFound', async () => {
    signIn('Customer');
    const router = renderApp('/yonetim/islemler');

    expect(await screen.findByRole('heading', { name: 'Sayfa bulunamadı' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/yonetim/islemler');
  });

  it('RequireAuth_AdminOnCustomerRoute_ShowsNotFound', async () => {
    signIn('Admin');
    renderApp('/toplu-transfer');

    expect(await screen.findByRole('heading', { name: 'Sayfa bulunamadı' })).toBeInTheDocument();
  });

  it('RequireAuth_AdminOnRoot_RedirectsToAdminHome', async () => {
    signIn('Admin');
    const router = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'İşlemler' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/yonetim/islemler');
  });

  it('RequireAuth_SessionClearedMidSession_RedirectsToLoginOnce', async () => {
    signIn('Customer');
    const router = renderApp('/hesaplar');
    await screen.findByRole('heading', { name: 'Hesaplarım' });

    session.clear();

    expect(await screen.findByRole('heading', { name: 'Giriş yapın' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fhesaplar');
  });
});

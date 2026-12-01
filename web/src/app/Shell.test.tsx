import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../api/session';
import { json, renderApp, signIn } from '../test/auth';

describe('Shell', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('Shell_Customer_ShowsCustomerMenuWithActiveItem', async () => {
    signIn('Customer');
    renderApp('/hesaplar/abc');

    const nav = await screen.findByRole('navigation', { name: 'Ana gezinme' });
    expect(within(nav).getByRole('link', { name: 'Hesaplarım' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Özet' })).not.toHaveAttribute('aria-current');
    expect(within(nav).queryByRole('link', { name: 'Müşteriler' })).not.toBeInTheDocument();
    expect(screen.getByText('Ayşe Yılmaz')).toBeInTheDocument();
  });

  it('Shell_Admin_ShowsAdminMenu', async () => {
    signIn('Admin');
    renderApp('/yonetim/musteriler');

    const nav = await screen.findByRole('navigation', { name: 'Ana gezinme' });
    expect(within(nav).getByRole('link', { name: 'Müşteriler' })).toHaveAttribute('aria-current', 'page');
    // Admins do not send money.
    expect(within(nav).queryByRole('button', { name: 'Para gönder' })).not.toBeInTheDocument();
  });

  it('Shell_Logout_ClearsSessionAndGoesToLogin', async () => {
    const user = userEvent.setup();
    // The accounts page loads its list first; only the logout call matters here.
    fetchMock.mockImplementation(async (path: string) =>
      path === '/api/auth/logout' ? new Response(null, { status: 204 }) : json({ data: [] }),
    );
    signIn('Customer');
    const router = renderApp('/hesaplar');

    await user.click(await screen.findByRole('button', { name: 'Çıkış' }));

    await screen.findByRole('heading', { name: 'Giriş yapın' });
    expect(router.state.location.pathname).toBe('/giris');
    expect(router.state.location.search).toBe('');
    expect(session.getAccessToken()).toBeNull();
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain('/api/auth/logout');
  });

  it('Shell_LogoutNetworkError_StillClearsLocally', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    signIn('Customer');
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Çıkış' }));

    await screen.findByRole('heading', { name: 'Giriş yapın' });
    expect(session.getAccessToken()).toBeNull();
  });
});

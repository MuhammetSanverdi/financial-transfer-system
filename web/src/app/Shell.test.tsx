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
    expect(within(nav).queryByRole('link', { name: 'Transfer' })).not.toBeInTheDocument();
  });

  it('Shell_MenuButton_TogglesMenuPanel', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    const toggle = await screen.findByRole('button', { name: 'Menü' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    await user.click(within(panel).getByRole('link', { name: 'Transfer' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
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

  it('Shell_MenuLinkNavigation_FocusesNewPageHeading', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    const toggle = await screen.findByRole('button', { name: 'Menü' });
    expect(screen.getByRole('heading', { name: 'Özet' })).not.toHaveFocus();
    await user.click(toggle);
    const panel = screen.getByRole('navigation', { name: 'Menü' });
    await user.click(within(panel).getByRole('link', { name: 'Transfer' }));

    expect(await screen.findByRole('heading', { name: 'Transfer' })).toHaveFocus();
  });

  it('Shell_MenuPanelClosed_StaysInDomHidden', async () => {
    signIn('Customer');
    renderApp('/');

    const toggle = await screen.findByRole('button', { name: 'Menü' });
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveAttribute('hidden');
  });
});

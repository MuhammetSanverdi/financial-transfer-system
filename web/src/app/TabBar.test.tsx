import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../api/session';
import { json, renderApp, signIn } from '../test/auth';

const tabBar = () => screen.findByRole('navigation', { name: 'Sekmeler' });

describe('TabBar', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (path: string) =>
      // Pages only need to render something; their data is not under test.
      path === '/api/auth/logout' ? new Response(null, { status: 204 }) : json({}, 500),
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('TabBar_Customer_ShowsCustomerTabsWithNestedRouteActive', async () => {
    signIn('Customer');
    renderApp('/hesaplar/abc');

    const bar = await tabBar();
    expect(Array.from(bar.children).map((t) => t.textContent)).toEqual(['Özet', 'Hesaplar', 'Gönder', 'Raporlar', 'Menü']);
    expect(within(bar).getByRole('link', { name: 'Hesaplar' })).toHaveAttribute('aria-current', 'page');
    // An action, not a page: named in full, never current.
    const send = within(bar).getByRole('button', { name: 'Para gönder' });
    expect(send).not.toHaveAttribute('aria-current');
    expect(send).toHaveAttribute('aria-haspopup', 'dialog');
    expect(within(bar).getByRole('link', { name: 'Özet' })).not.toHaveAttribute('aria-current');
    expect(within(bar).getByRole('button', { name: 'Menü' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('TabBar_Admin_ShowsAdminTabs', async () => {
    signIn('Admin');
    renderApp('/yonetim/musteriler/abc');

    const bar = await tabBar();
    const names = within(bar)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(names).toEqual(['Müşteriler', 'İşlemler', 'Raporlar']);
    expect(within(bar).getByRole('link', { name: 'Müşteriler' })).toHaveAttribute('aria-current', 'page');
  });

  it.each([
    ['Customer', 'Hesaplar'],
    ['Admin', 'İşlemler'],
  ] as const)('TabBar_TransactionDetail_HighlightsParentTab_%s', async (role, tab) => {
    signIn(role);
    renderApp('/islemler/TRX-1');

    const bar = await tabBar();
    expect(within(bar).getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('banner')).getByText('İşlem detayı')).toBeInTheDocument();
  });

  it('MenuSheet_Customer_ListsRemainingPagesAndEscapeReturnsFocus', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    const bar = await tabBar();
    const menu = within(bar).getByRole('button', { name: 'Menü' });
    await user.click(menu);

    const sheet = screen.getByRole('dialog', { name: 'Menü' });
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(within(sheet).getByText('Ayşe Yılmaz')).toBeInTheDocument();
    const links = within(sheet)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(links).toEqual(['Toplu transfer', 'Şifre değiştir']);
    expect(within(sheet).getByRole('button', { name: 'Çıkış' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Kapat' })).toHaveFocus();
    // The page behind is inert; the tab bar stays usable above the scrim.
    expect(screen.getByRole('main', { hidden: true }).closest('[inert]')).not.toBeNull();
    expect(bar.closest('[inert]')).toBeNull();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Menü' })).not.toBeInTheDocument();
    expect(menu).toHaveFocus();
    expect(document.querySelector('[inert]')).toBeNull();
  });

  it('MenuSheet_ScrimClick_Closes', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    await user.click(within(await tabBar()).getByRole('button', { name: 'Menü' }));
    const sheet = screen.getByRole('dialog', { name: 'Menü' });
    await user.click(sheet.previousElementSibling as HTMLElement);

    expect(screen.queryByRole('dialog', { name: 'Menü' })).not.toBeInTheDocument();
  });

  it('MenuSheet_Admin_HasBatchesPasswordAndLogout', async () => {
    const user = userEvent.setup();
    signIn('Admin');
    renderApp('/raporlar');

    await user.click(within(await tabBar()).getByRole('button', { name: 'Menü' }));
    const sheet = screen.getByRole('dialog', { name: 'Menü' });
    const links = within(sheet)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(links).toEqual(['Toplu transferler', 'Şifre değiştir']);
    expect(within(sheet).getByRole('button', { name: 'Çıkış' })).toBeInTheDocument();
  });

  it('MenuSheet_LinkNavigation_ClosesAndFocusesNewPageHeading', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    await user.click(within(await tabBar()).getByRole('button', { name: 'Menü' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Menü' })).getByRole('link', { name: 'Toplu transfer' }));

    expect(await screen.findByRole('heading', { name: 'Toplu transfer', level: 1 })).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Menü' })).not.toBeInTheDocument();
  });

  it('TabBar_TabNavigation_FocusesNewPageHeading', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    renderApp('/');

    await user.click(within(await tabBar()).getByRole('link', { name: 'Raporlar' }));

    expect(await screen.findByRole('heading', { name: 'Raporlar', level: 1 })).toHaveFocus();
  });

  it('TabBar_SendTab_OpensModalOverMenuSheet', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    const router = renderApp('/raporlar');

    const bar = await tabBar();
    await user.click(within(bar).getByRole('button', { name: 'Menü' }));
    const send = within(bar).getByRole('button', { name: 'Para gönder' });
    await user.click(send);

    // The "Menü" sheet gives way to the modal; the page stays.
    expect(await screen.findByRole('dialog', { name: 'Para gönder' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Menü' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/raporlar');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(send).toHaveFocus();
    // The other tabs keep working.
    await user.click(within(bar).getByRole('link', { name: 'Özet' }));
    expect(await screen.findByRole('heading', { name: 'Özet', level: 1 })).toBeInTheDocument();
  });

  it('MenuSheet_Logout_ClearsSessionAndGoesToLogin', async () => {
    const user = userEvent.setup();
    signIn('Customer');
    const router = renderApp('/');

    await user.click(within(await tabBar()).getByRole('button', { name: 'Menü' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Menü' })).getByRole('button', { name: 'Çıkış' }));

    await screen.findByRole('heading', { name: 'Giriş yapın' });
    expect(router.state.location.pathname).toBe('/giris');
    expect(session.getAccessToken()).toBeNull();
  });

  it('TabBar_PasswordChangePending_IsNotShown', async () => {
    signIn('Customer', true);
    renderApp('/sifre-degistir');

    await screen.findByRole('button', { name: 'Çıkış' });
    expect(screen.queryByRole('navigation', { name: 'Sekmeler' })).not.toBeInTheDocument();
  });
});

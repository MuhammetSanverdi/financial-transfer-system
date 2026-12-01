import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

describe('AccountsPage', () => {
  it('AccountsPage_Loading_ShowsSkeletonNotSpinner', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    renderApp('/hesaplar');

    // The table's own head over grey rows, not a spinner.
    const status = await screen.findByRole('status', { name: 'Yükleniyor' });
    expect(within(status).getByRole('columnheader', { name: 'Bakiye' })).toBeInTheDocument();
  });

  beforeEach(() => signIn('Customer'));
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('AccountsPage_Rows_ShowMaskedNumberStatusAndCopyFullNumber', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        routeFetch({
          'GET /api/accounts/me': json({
            data: [account({ balance: 23030.96 }), account({ id: 'a2', name: 'Eski', status: 'Passive', accountNumber: '1000200030009999' })],
          }),
        }),
      ),
    );
    renderApp('/hesaplar');

    const link = await screen.findByRole('link', { name: 'Vadesiz TL' });
    expect(link).toHaveAttribute('href', '/hesaplar/a1');
    const row = link.closest('tr')!;
    // Currency in the subline instead of its own column.
    expect(row).toHaveTextContent('TL ·•••• 4821');
    expect(screen.queryByRole('columnheader', { name: 'Para birimi' })).not.toBeInTheDocument();
    expect(row).not.toHaveTextContent('1000200030004821');
    expect(row).toHaveTextContent('23.030,96 ₺');
    expect(row).toHaveTextContent('Aktif');
    expect(screen.getByRole('link', { name: 'Eski' }).closest('tr')).toHaveTextContent('Pasif');
    expect(screen.getByText('1 aktif · 1 pasif hesap')).toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Vadesiz TL hesap numarasını kopyala' }));
    expect(await navigator.clipboard.readText()).toBe('1000200030004821');
    expect(await screen.findByText('Hesap numarası kopyalandı')).toBeInTheDocument();
  });

  it('AccountsPage_ClickOnRow_OpensThatRowsAccount', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        routeFetch({
          'GET /api/accounts/me': json({
            data: [account(), account({ id: 'a2', name: 'Eski', status: 'Passive', accountNumber: '1000200030009999' })],
          }),
        }),
      ),
    );
    const router = renderApp('/hesaplar');

    // A click anywhere on the active row, not the last row's account (Safari bug with stretched links on <tr>).
    const row = (await screen.findByRole('link', { name: 'Vadesiz TL' })).closest('tr')!;
    await user.click(within(row).getByText('Aktif'));
    expect(router.state.location.pathname).toBe('/hesaplar/a1');
  });

  it('AccountsPage_CopyInRow_DoesNotOpenAccount', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(routeFetch({ 'GET /api/accounts/me': json({ data: [account()] }) })));
    const router = renderApp('/hesaplar');

    const row = (await screen.findByRole('link', { name: 'Vadesiz TL' })).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Vadesiz TL hesap numarasını kopyala' }));
    expect(router.state.location.pathname).toBe('/hesaplar');
  });

  it('AccountsPage_ManyAccounts_ActiveSectionFirst_PassiveFoldedAndSorted', async () => {
    const user = userEvent.setup();
    const passive = Array.from({ length: 4 }, (_, i) =>
      account({ id: `p${i}`, name: `Pasif ${i}`, status: 'Passive', currency: i === 0 ? 'EUR' : 'TRY', balance: i }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(
        routeFetch({
          'GET /api/accounts/me': json({
            data: [
              passive[0],
              account({ id: 'eur', name: 'Euro', currency: 'EUR', balance: 900 }),
              passive[1],
              account({ id: 'small', name: 'Küçük TL', balance: 5 }),
              passive[2],
              account({ id: 'big', name: 'Büyük TL', balance: 500 }),
              passive[3],
            ],
          }),
        }),
      ),
    );
    renderApp('/hesaplar');

    // Active: TL before EUR, the larger TL balance first.
    const activePanel = (await screen.findByRole('heading', { name: 'Aktif hesaplar (3)' })).closest('section')!;
    const names = (el: HTMLElement) => within(el).getAllByRole('link').map((l) => l.textContent);
    expect(names(activePanel)).toEqual(['Büyük TL', 'Küçük TL', 'Euro']);
    expect(screen.getByText('3 aktif · 4 pasif hesap')).toBeInTheDocument();

    // More than three passive accounts start folded; TL ones (larger balance first) before EUR.
    const summary = screen.getByText('Pasif hesaplar (4)');
    const fold = summary.closest('details')!;
    expect(fold).not.toHaveAttribute('open');
    expect(names(fold)).toEqual(['Pasif 3', 'Pasif 2', 'Pasif 1', 'Pasif 0']);
    await user.click(summary);
    expect(fold).toHaveAttribute('open');
  });

  it('AccountsPage_OnlyPassive_ShowsEmptyActiveSection_AndOpenFold', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(routeFetch({ 'GET /api/accounts/me': json({ data: [account({ status: 'Passive', name: 'Eski' })] }) })),
    );
    renderApp('/hesaplar');

    expect(await screen.findByRole('heading', { name: 'Aktif hesaplar (0)' })).toBeInTheDocument();
    expect(screen.getByText('Aktif hesabınız yok.')).toBeInTheDocument();
    expect(screen.getByText('Pasif hesaplar (1)').closest('details')).toHaveAttribute('open');
  });
});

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
    expect(screen.getByText('2 hesap')).toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Vadesiz TL hesap numarasını kopyala' }));
    expect(await navigator.clipboard.readText()).toBe('1000200030004821');
    expect(await screen.findByText('Hesap numarası kopyalandı')).toBeInTheDocument();
  });
});

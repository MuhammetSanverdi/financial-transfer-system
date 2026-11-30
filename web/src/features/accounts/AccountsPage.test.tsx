import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

describe('AccountsPage', () => {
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
    expect(row).toHaveTextContent('•••• 4821');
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

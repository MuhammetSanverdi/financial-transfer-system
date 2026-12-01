import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { account, routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

function customer(status: 'Active' | 'Passive') {
  return {
    id: 'c1',
    firstName: 'Ayşe',
    lastName: 'Yılmaz',
    identityNumber: '12345678901',
    email: 'ayse@ft.local',
    phoneNumber: '+905551234567',
    createdAt: '2026-11-01T09:00:00Z',
    accounts: [account({ id: 'a1', status })],
  };
}

describe('AccountStatusDialog', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    signIn('Admin');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('AccountStatusDialog_Confirm_PatchesAndInvalidates', async () => {
    const user = userEvent.setup();
    let status: 'Active' | 'Passive' = 'Active';
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers/c1': () => json({ data: customer(status) }),
        'PATCH /api/accounts/a1/status': () => {
          status = 'Passive';
          return json({ data: account({ status }) });
        },
      }),
    );
    renderApp('/yonetim/musteriler/c1');

    await user.click(await screen.findByRole('button', { name: 'Pasif yap, •••• 4821' }));
    const dialog = screen.getByRole('alertdialog', { name: '•••• 4821 numaralı hesabı pasif yap?' });
    expect(within(dialog).getByText('Pasif hesaptan ve pasif hesaba para hareketi yapılamaz.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Pasif yap' }));

    expect(await screen.findByRole('button', { name: 'Aktif yap, •••• 4821' })).toBeInTheDocument();
    const patch = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH');
    expect(JSON.parse((patch?.[1] as RequestInit).body as string)).toEqual({ status: 'Passive' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('AccountStatusDialog_Buttons_DangerToPassivate_PositiveToActivate', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers/c1': json({
          data: { ...customer('Active'), accounts: [account({ id: 'a1' }), account({ id: 'a2', status: 'Passive', accountNumber: '1000200030009999' })] },
        }),
      }),
    );
    renderApp('/yonetim/musteriler/c1');

    const passivate = await screen.findByRole('button', { name: 'Pasif yap, •••• 4821' });
    const activate = screen.getByRole('button', { name: 'Aktif yap, •••• 9999' });
    expect(passivate).toHaveAttribute('data-variant', 'danger');
    expect(activate).toHaveAttribute('data-variant', 'positive');

    await user.click(activate);
    const dialog = screen.getByRole('alertdialog', { name: '•••• 9999 numaralı hesabı aktif yap?' });
    expect(within(dialog).getByRole('button', { name: 'Aktif yap' })).toHaveAttribute('data-variant', 'positive');
    await user.keyboard('{Escape}');
    await user.click(passivate);
    expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Pasif yap' })).toHaveAttribute('data-variant', 'danger');
  });

  it('AccountStatusDialog_Conflict_ShowsRefreshToastAndRefetches', async () => {
    const user = userEvent.setup();
    let gets = 0;
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers/c1': () => {
          gets++;
          return json({ data: customer('Active') });
        },
        'PATCH /api/accounts/a1/status': () => json({ status: 409, title: 'Conflict' }, 409),
      }),
    );
    renderApp('/yonetim/musteriler/c1');

    await user.click(await screen.findByRole('button', { name: 'Pasif yap, •••• 4821' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Pasif yap' }));

    expect(await screen.findByText('Kayıt başka biri tarafından değişti, yenileyin.')).toBeInTheDocument();
    await waitFor(() => expect(gets).toBe(2));
  });
});

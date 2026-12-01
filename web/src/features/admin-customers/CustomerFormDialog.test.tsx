import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { routeFetch } from '../../test/api';
import { json, renderApp, signIn } from '../../test/auth';

const created = {
  id: 'c9',
  firstName: 'Ayşe',
  lastName: 'Yılmaz',
  identityNumber: '12345678901',
  email: 'ayse@ft.local',
  phoneNumber: '+905551234567',
  createdAt: '2026-11-01T09:00:00Z',
  accounts: [],
};
const empty = { items: [], page: 1, pageSize: 20, totalCount: 0 };

describe('CustomerFormDialog', () => {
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

  async function fill(user: ReturnType<typeof userEvent.setup>, password = 'Gecici123!') {
    // The list is empty, so the empty state holds the only "Yeni müşteri" button.
    await screen.findByText('Henüz müşteri yok.');
    await user.click(screen.getByRole('button', { name: 'Yeni müşteri' }));
    const dialog = screen.getByRole('dialog', { name: 'Yeni müşteri' });
    await user.type(within(dialog).getByLabelText('Ad'), 'Ayşe');
    await user.type(within(dialog).getByLabelText('Soyad'), 'Yılmaz');
    await user.type(within(dialog).getByLabelText('Kimlik numarası'), '12345678901');
    await user.type(within(dialog).getByLabelText('E-posta'), 'ayse@ft.local');
    await user.type(within(dialog).getByLabelText('Telefon'), '+905551234567');
    await user.type(within(dialog).getByLabelText('Geçici şifre'), password);
    return dialog;
  }

  it('CustomerFormDialog_409Email_ShowsFieldError', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers': () => json({ data: empty }),
        'POST /api/customers': () =>
          json({ status: 409, title: 'A user with this email already exists.', errors: { email: ['A user with this email already exists.'] } }, 409),
      }),
    );
    renderApp('/yonetim/musteriler');

    const dialog = await fill(user);
    await user.click(within(dialog).getByRole('button', { name: 'Müşteri oluştur' }));

    expect(await within(dialog).findByText('Bu e-posta ile kayıtlı bir kullanıcı var.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('E-posta')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Yeni müşteri' })).toBeInTheDocument();
  });

  it('CustomerFormDialog_WeakPassword_ChecklistBlocksSubmit', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(routeFetch({ 'GET /api/customers': () => json({ data: empty }) }));
    renderApp('/yonetim/musteriler');

    const dialog = await fill(user, 'abc');
    await user.click(within(dialog).getByRole('button', { name: 'Müşteri oluştur' }));

    expect(await within(dialog).findByText('Şifre kurallarını sağlayın.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === 'POST')).toBe(false);
  });

  it('CustomerFormDialog_Create_PostsAndOpensDetail', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      routeFetch({
        'GET /api/customers': () => json({ data: empty }),
        'POST /api/customers': () => json({ data: created }, 201),
        'GET /api/customers/c9': () => json({ data: created }),
      }),
    );
    const router = renderApp('/yonetim/musteriler');

    const dialog = await fill(user);
    await user.click(within(dialog).getByRole('button', { name: 'Müşteri oluştur' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ayşe Yılmaz' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/yonetim/musteriler/c9');
    const post = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
    expect(JSON.parse((post?.[1] as RequestInit).body as string)).toMatchObject({ identityNumber: '12345678901', initialPassword: 'Gecici123!' });
  });
});

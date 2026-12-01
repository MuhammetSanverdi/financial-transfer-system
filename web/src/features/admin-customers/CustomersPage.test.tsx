import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { json, renderApp, signIn } from '../../test/auth';

function item(n: number) {
  return {
    id: `c${n}`,
    fullName: `Müşteri ${n}`,
    email: `m${n}@ft.local`,
    phoneNumber: '+905551234567',
    accountCount: 1,
    createdAt: '2026-11-01T09:00:00Z',
  };
}

describe('CustomersPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let urls: URLSearchParams[];

  beforeEach(() => {
    urls = [];
    fetchMock = vi.fn(async (input: string) => {
      const query = new URLSearchParams(input.split('?')[1]);
      urls.push(query);
      const page = Number(query.get('Page'));
      return json({ data: { items: [item(page)], page, pageSize: 20, totalCount: 45 } });
    });
    vi.stubGlobal('fetch', fetchMock);
    signIn('Admin');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('CustomersPage_Search_DebouncesAndResetsPage', async () => {
    const user = userEvent.setup();
    const router = renderApp('/yonetim/musteriler?page=2');

    expect(await screen.findByText('21–40 / 45')).toBeInTheDocument();
    const before = urls.length;

    await user.type(screen.getByLabelText('Müşteri ara'), 'ayse');
    // Nothing is requested while typing; one request follows the pause.
    expect(urls.length).toBe(before);
    await waitFor(() => expect(urls.at(-1)?.get('Search')).toBe('ayse'));
    expect(urls.length).toBe(before + 1);
    expect(urls.at(-1)?.get('Page')).toBe('1');
    expect(router.state.location.search).toBe('?q=ayse');
  });

  it('CustomersPage_UrlChange_ResyncsSearchInput', async () => {
    const router = renderApp('/yonetim/musteriler?q=ali');

    expect(await screen.findByLabelText('Müşteri ara')).toHaveValue('ali');
    // Like the "Müşteriler" menu link: the URL drops `q`.
    await act(() => router.navigate('/yonetim/musteriler'));

    expect(screen.getByLabelText('Müşteri ara')).toHaveValue('');
    // The debounce must not write the old text back.
    await new Promise((r) => setTimeout(r, 400));
    expect(router.state.location.search).toBe('');
  });

  it('CustomersPage_NoCustomers_ShowsOnePrimaryButton', async () => {
    fetchMock.mockImplementation(async () => json({ data: { items: [], page: 1, pageSize: 20, totalCount: 0 } }));
    renderApp('/yonetim/musteriler');

    expect(await screen.findByText('Henüz müşteri yok.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Yeni müşteri' })).toHaveLength(1);
  });

  it('CustomersPage_Paging_ShowsRangeAndMovesPages', async () => {
    const user = userEvent.setup();
    renderApp('/yonetim/musteriler');

    expect(await screen.findByText('1–20 / 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Önceki' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Sonraki' }));
    expect(await screen.findByText('21–40 / 45')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sonraki' }));
    expect(await screen.findByText('41–45 / 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sonraki' })).toBeDisabled();
  });
});

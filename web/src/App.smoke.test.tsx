import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('App_NoRefreshCookie_ShowsLogin', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(screen.getByRole('status', { name: 'Oturum yükleniyor' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Giriş yapın' })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/refresh');
  });

  it('App_BootNetworkError_ShowsRetryThenLogin', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Tekrar dene' }));

    expect(await screen.findByRole('heading', { name: 'Giriş yapın' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

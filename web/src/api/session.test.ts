import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { session } from './session';
import type { components } from './schema';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];

const login: LoginCommandResponse = {
  accessToken: 'token-1',
  expiresAt: '2026-11-30T12:00:00Z',
  mustChangePassword: false,
  user: { userId: 'u1', email: 'a@b.c', role: 'Customer', customerId: 'c1', fullName: 'Ada' },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('session', () => {
  beforeEach(() => session.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('setSession_StoresTokenAndUser_AndNotifies', () => {
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    session.setSession(login);
    expect(session.getAccessToken()).toBe('token-1');
    expect(session.user()?.email).toBe('a@b.c');
    expect(session.mustChangePassword()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    session.clear();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('refresh_ConcurrentCallers_ShareOneRequest', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ data: { ...login, accessToken: 'token-2' } }));
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([session.refresh(), session.refresh(), session.refresh()]);

    expect(results).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', expect.objectContaining({ method: 'POST' }));
    expect(session.getAccessToken()).toBe('token-2');
  });

  it('refresh_Unauthorized_ClearsAndReturnsFalse', async () => {
    session.setSession(login);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));

    expect(await session.refresh()).toBe(false);
    expect(session.getAccessToken()).toBeNull();
    expect(session.user()).toBeNull();
  });

  it.each([429, 503])('refresh_Transient%s_ThrowsAndKeepsSession', async (status) => {
    session.setSession(login);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status })));

    const error = await session.refresh().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(status);
    expect(session.getAccessToken()).toBe('token-1');
  });

  it('refresh_NetworkFailure_ThrowsAndKeepsSession', async () => {
    session.setSession(login);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));

    const error = (await session.refresh().catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(session.getAccessToken()).toBe('token-1');
  });

  it('refresh_ClearDuringFlight_DoesNotReviveSession', async () => {
    let resolveFetch: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (resolveFetch = resolve))));
    session.setSession(login);

    const pending = session.refresh();
    session.clear();
    resolveFetch(jsonResponse({ data: { ...login, accessToken: 'token-2' } }));

    expect(await pending).toBe(false);
    expect(session.getAccessToken()).toBeNull();
  });

  it('refresh_AfterSettled_StartsNewRequest', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ data: login }));
    vi.stubGlobal('fetch', fetchMock);
    await session.refresh();
    await session.refresh();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

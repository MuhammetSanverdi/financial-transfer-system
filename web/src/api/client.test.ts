import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiDownload, apiFetch } from './client';
import { ApiError } from './errors';
import { session } from './session';
import type { components } from './schema';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];

const login: LoginCommandResponse = {
  accessToken: 'old-token',
  expiresAt: '2026-11-30T12:00:00Z',
  mustChangePassword: false,
  user: { userId: 'u1', email: 'a@b.c', role: 'Customer', customerId: 'c1', fullName: 'Ada' },
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

function problem(body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status: body.status as number,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

function headerOf(call: unknown[], name: string): string | null {
  const init = call[1] as RequestInit;
  return new Headers(init.headers).get(name);
}

describe('apiFetch', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    session.setSession(login);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    session.clear();
  });

  it('apiFetch_SuccessEnvelope_ReturnsData', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: { id: 7 }, isSuccess: true, message: null, errorType: 'None', errors: null }));

    const result = await apiFetch<{ id: number }>('/api/accounts/me');

    expect(result).toEqual({ data: { id: 7 }, replayed: false });
    const call = fetchMock.mock.calls[0];
    expect(call[0]).toBe('/api/accounts/me');
    expect(headerOf(call, 'Authorization')).toBe('Bearer old-token');
    expect((call[1] as RequestInit).credentials).toBe('same-origin');
  });

  it('apiFetch_NoContent_ReturnsUndefinedData', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const result = await apiFetch<void>('/api/auth/logout', { method: 'POST' });
    expect(result).toEqual({ data: undefined, replayed: false });
  });

  it('apiFetch_ProblemJson_ThrowsApiErrorWithCodeAndErrors', async () => {
    fetchMock.mockResolvedValueOnce(
      problem({
        status: 400,
        title: 'Doğrulama hatası',
        code: 'validation',
        traceId: 'trace-1',
        errors: { Amount: ['Tutar sıfırdan büyük olmalı.'] },
      }),
    );

    const error = await apiFetch('/api/transactions/deposits', { method: 'POST' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe('validation');
    expect(apiError.title).toBe('Doğrulama hatası');
    expect(apiError.traceId).toBe('trace-1');
    expect(apiError.errors).toEqual({ Amount: ['Tutar sıfırdan büyük olmalı.'] });
  });

  it('apiFetch_422_KeepsFailedTransactionInData', async () => {
    const failed = { transactionNumber: 'TX-1', status: 'Failed', failureReason: 'InsufficientFunds' };
    fetchMock.mockResolvedValueOnce(problem({ status: 422, title: 'İşlem gerçekleşmedi', code: 'insufficientFunds', data: failed }));

    const error = (await apiFetch('/api/transactions/transfers', { method: 'POST' }).catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(422);
    expect(error.data).toEqual(failed);
  });

  it('apiFetch_NonJsonError_StillThrowsApiError', async () => {
    fetchMock.mockResolvedValueOnce(new Response('Bad gateway', { status: 502 }));
    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(502);
  });

  it('apiFetch_401_RefreshesOnceAndRetries', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(json({ data: { ...login, accessToken: 'new-token' } }))
      .mockResolvedValueOnce(json({ data: 'ok' }));

    const result = await apiFetch<string>('/api/accounts/me');

    expect(result.data).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(headerOf(fetchMock.mock.calls[2], 'Authorization')).toBe('Bearer new-token');
  });

  it('apiFetch_401AfterRetry_DoesNotRefreshAgain', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(json({ data: login }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('apiFetch_401AndRefreshFails_ClearsSessionAndThrows', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(session.getAccessToken()).toBeNull();
  });

  it('apiFetch_401FromAuthRoute_DoesNotRefresh', async () => {
    fetchMock.mockResolvedValueOnce(problem({ status: 401, title: 'Geçersiz bilgiler', code: 'invalidCredentials' }));

    const error = (await apiFetch('/api/auth/login', { method: 'POST' }).catch((e: unknown) => e)) as ApiError;

    expect(error.code).toBe('invalidCredentials');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('apiFetch_401FromChangePassword_RefreshesAndRetries', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(json({ data: { ...login, accessToken: 'new-token' } }))
      .mockResolvedValueOnce(json({ data: login }));

    await apiFetch('/api/auth/change-password', { method: 'POST', body: '{}' });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(headerOf(fetchMock.mock.calls[2], 'Authorization')).toBe('Bearer new-token');
  });

  it('apiFetch_Concurrent401s_ShareOneRefresh', async () => {
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (path: string, init: RequestInit) => {
      if (path === '/api/auth/refresh') {
        refreshCalls++;
        return json({ data: { ...login, accessToken: 'new-token' } });
      }
      return new Headers(init.headers).get('Authorization') === 'Bearer new-token'
        ? json({ data: path })
        : new Response(null, { status: 401 });
    });

    const results = await Promise.all([apiFetch('/api/a'), apiFetch('/api/b'), apiFetch('/api/c')]);

    expect(results.map((r) => r.data)).toEqual(['/api/a', '/api/b', '/api/c']);
    expect(refreshCalls).toBe(1);
  });

  it('apiFetch_EmptyBody200_ReturnsUndefinedData', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    const result = await apiFetch('/api/accounts/me');
    expect(result.data).toBeUndefined();
  });

  it('apiFetch_HtmlBody200_ThrowsApiError', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }));

    const error = (await apiFetch('/api/acounts/me').catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('invalidResponse');
  });

  it('apiFetch_NetworkFailure_ThrowsApiErrorWithStatusZero', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
  });

  it('apiFetch_Aborted_RethrowsAbortError', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'));
    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as DOMException;
    expect(error.name).toBe('AbortError');
  });

  it('apiFetch_Late401WithOldToken_RetriesWithoutRefresh', async () => {
    fetchMock.mockImplementation(async (_path: string, init: RequestInit) => {
      if (new Headers(init.headers).get('Authorization') === 'Bearer new-token') return json({ data: 'ok' });
      // Another request finished a refresh while this one was in flight.
      session.setSession({ ...login, accessToken: 'new-token' });
      return new Response(null, { status: 401 });
    });

    const result = await apiFetch<string>('/api/accounts/me');

    expect(result.data).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.some((call) => call[0] === '/api/auth/refresh')).toBe(false);
  });

  it('apiFetch_401AndRefreshRateLimited_ThrowsAndKeepsSession', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));

    const error = (await apiFetch('/api/accounts/me').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(429);
    expect(session.getAccessToken()).toBe('old-token');
  });

  it('apiFetch_Replayed422_SetsReplayedOnError', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 422, title: 'x', data: {} }), {
        status: 422,
        headers: { 'Content-Type': 'application/problem+json', 'Idempotency-Replayed': 'true' },
      }),
    );
    const error = (await apiFetch('/api/transactions/transfers', { method: 'POST' }).catch((e: unknown) => e)) as ApiError;
    expect(error.replayed).toBe(true);
  });

  it('apiFetch_ReplayHeader_SetsReplayed', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: { transactionNumber: 'TX-1' } }, 201, { 'Idempotency-Replayed': 'true' }));

    const result = await apiFetch('/api/transactions/deposits', { method: 'POST' });

    expect(result.replayed).toBe(true);
  });

  it('apiFetch_SendsIdempotencyKeyHeader', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: null }, 201));

    await apiFetch('/api/transactions/deposits', { method: 'POST', body: '{}', idempotencyKey: 'key-123' });

    const call = fetchMock.mock.calls[0];
    expect(headerOf(call, 'Idempotency-Key')).toBe('key-123');
    expect(headerOf(call, 'Content-Type')).toBe('application/json');
    expect(call[1]).not.toHaveProperty('idempotencyKey');
  });
});

describe('apiDownload', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    session.clear();
  });

  it('apiDownload_401_RefreshesAndReturnsBlob', async () => {
    session.setSession(login);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(json({ data: { ...login, accessToken: 'new-token' } }))
      .mockResolvedValueOnce(new Response('a;b\n1;2', { status: 200, headers: { 'Content-Type': 'text/csv' } }));
    vi.stubGlobal('fetch', fetchMock);

    const blob = await apiDownload('/api/accounts/1/transactions/export');

    expect(await blob.text()).toBe('a;b\n1;2');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

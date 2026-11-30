import { ApiError, networkError, toApiError } from './errors';
import { session } from './session';

export type ApiRequestInit = RequestInit & { idempotencyKey?: string };
export type ApiResult<T> = { data: T; replayed: boolean };

async function send(path: string, init: ApiRequestInit, token: string | null): Promise<Response> {
  const { idempotencyKey, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  if (typeof rest.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    return await fetch(path, { ...rest, headers, credentials: 'same-origin' });
  } catch (error) {
    // Cancellation (TanStack Query aborts) must stay an AbortError.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw networkError();
  }
}

// Their 401 means bad credentials or no session, not an expired access token.
const NO_REFRESH_PATHS = ['/api/auth/login', '/api/auth/refresh', '/api/auth/logout'];

// One refresh-and-retry on 401; the session endpoints are excluded so a failed refresh cannot loop.
async function sendWithRefresh(path: string, init: ApiRequestInit): Promise<Response> {
  const usedToken = session.getAccessToken();
  const response = await send(path, init, usedToken);
  if (response.status !== 401 || NO_REFRESH_PATHS.includes(path)) return response;

  // Another request already refreshed while this one was in flight: just retry with the new token.
  const latest = session.getAccessToken();
  if (latest !== null && latest !== usedToken) return send(path, init, latest);

  if (!(await session.refresh())) return response;
  return send(path, init, session.getAccessToken());
}

export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<ApiResult<T>> {
  const response = await sendWithRefresh(path, init);
  if (!response.ok) throw await toApiError(response);

  const replayed = response.headers.get('Idempotency-Replayed') === 'true';
  const text = await response.text();
  if (text === '') return { data: undefined as T, replayed };
  try {
    const body = JSON.parse(text) as { data: T };
    return { data: body.data, replayed };
  } catch {
    // e.g. the SPA's index.html served for a mistyped /api path.
    throw new ApiError(response.status, { title: 'Sunucudan beklenmeyen bir yanıt geldi.', code: 'invalidResponse' });
  }
}

export async function apiDownload(path: string): Promise<Blob> {
  const response = await sendWithRefresh(path, {});
  if (!response.ok) throw await toApiError(response);
  return response.blob();
}

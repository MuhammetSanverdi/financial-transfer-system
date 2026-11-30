import { toApiError } from './errors';
import { session } from './session';

export type ApiRequestInit = RequestInit & { idempotencyKey?: string };
export type ApiResult<T> = { data: T; replayed: boolean };

async function send(path: string, init: ApiRequestInit): Promise<Response> {
  const { idempotencyKey, ...rest } = init;
  const headers = new Headers(rest.headers);
  const token = session.getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  if (typeof rest.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...rest, headers, credentials: 'same-origin' });
}

// One refresh-and-retry on 401; auth routes are excluded so a failed refresh cannot loop.
async function sendWithRefresh(path: string, init: ApiRequestInit): Promise<Response> {
  const response = await send(path, init);
  if (response.status !== 401 || path.startsWith('/api/auth/')) return response;
  if (!(await session.refresh())) return response;
  return send(path, init);
}

export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<ApiResult<T>> {
  const response = await sendWithRefresh(path, init);
  if (!response.ok) throw await toApiError(response);

  const replayed = response.headers.get('Idempotency-Replayed') === 'true';
  if (response.status === 204) return { data: undefined as T, replayed };
  const body = (await response.json()) as { data: T };
  return { data: body.data, replayed };
}

export async function apiDownload(path: string): Promise<Blob> {
  const response = await sendWithRefresh(path, {});
  if (!response.ok) throw await toApiError(response);
  return response.blob();
}

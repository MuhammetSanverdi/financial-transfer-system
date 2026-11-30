import { networkError, toApiError } from './errors';
import type { components } from './schema';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];
type UserProfileResponse = components['schemas']['UserProfileResponse'];
type Listener = () => void;

// In memory only; the refresh token stays in the HttpOnly cookie.
let current: LoginCommandResponse | null = null;
let pendingRefresh: Promise<boolean> | null = null;
// Bumped on every sign-in/sign-out so a refresh that started earlier cannot overwrite the newer state.
let generation = 0;
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

// true = new token; false = refresh token rejected (signed out); throws ApiError on transient failures.
async function requestRefresh(): Promise<boolean> {
  const started = generation;
  let response: Response;
  try {
    response = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
  } catch {
    throw networkError();
  }

  if (started !== generation) return session.getAccessToken() !== null;

  if (response.status === 401 || response.status === 403) {
    session.clear();
    return false;
  }
  if (!response.ok) throw await toApiError(response);

  const body = (await response.json()) as { data: LoginCommandResponse };
  if (started !== generation) return session.getAccessToken() !== null;
  session.setSession(body.data);
  return true;
}

export const session = {
  // Identity changes on every sign-in, refresh and sign-out; for useSyncExternalStore.
  snapshot(): LoginCommandResponse | null {
    return current;
  },

  getAccessToken(): string | null {
    return current?.accessToken ?? null;
  },

  user(): UserProfileResponse | null {
    return current?.user ?? null;
  },

  mustChangePassword(): boolean {
    return current?.mustChangePassword ?? false;
  },

  setSession(login: LoginCommandResponse): void {
    generation++;
    current = login;
    notify();
  },

  clear(): void {
    generation++;
    if (current === null) return;
    current = null;
    notify();
  },

  // Single-flight: concurrent callers share one refresh request.
  refresh(): Promise<boolean> {
    pendingRefresh ??= requestRefresh().finally(() => {
      pendingRefresh = null;
    });
    return pendingRefresh;
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

import type { components } from './schema';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];
type UserProfileResponse = components['schemas']['UserProfileResponse'];
type Listener = () => void;

// In memory only; the refresh token stays in the HttpOnly cookie.
let current: LoginCommandResponse | null = null;
let pendingRefresh: Promise<boolean> | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

async function requestRefresh(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    if (!response.ok) {
      session.clear();
      return false;
    }
    const body = (await response.json()) as { data: LoginCommandResponse };
    session.setSession(body.data);
    return true;
  } catch {
    session.clear();
    return false;
  }
}

export const session = {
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
    current = login;
    notify();
  },

  clear(): void {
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

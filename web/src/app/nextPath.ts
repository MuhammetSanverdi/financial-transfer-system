const ADMIN_HOME = '/yonetim/islemler';

export function roleHome(role: string | undefined): string {
  return role === 'Admin' ? ADMIN_HOME : '/';
}

// Open-redirect guard: only same-app paths. "//host" and "/\host" are protocol-relative in browsers, and
// URL parsing strips tabs/newlines ("/\t/host" becomes "//host"), so controls, spaces and backslashes are refused.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000- \u007f\\]/;

export function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || UNSAFE_CHARS.test(raw)) return null;
  if (new URL(raw, window.location.origin).origin !== window.location.origin) return null;
  if (raw === '/giris' || raw.startsWith('/giris?') || raw.startsWith('/giris/')) return null;
  return raw;
}

export function loginPath(next: string): string {
  return `/giris?next=${encodeURIComponent(next)}`;
}

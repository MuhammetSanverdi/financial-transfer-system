import { useSyncExternalStore } from 'react';

// Below 640px pickers open as bottom sheets instead of popovers.
export const PHONE_QUERY = '(max-width: 639.98px)';

function subscribe(cb: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

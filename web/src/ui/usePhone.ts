import { useSyncExternalStore } from 'react';

// Below 640px pickers open as bottom sheets instead of popovers.
export const PHONE_QUERY = '(max-width: 639.98px)';
// From 1280px a page may keep its filters open in a side column.
export const WIDE_QUERY = '(min-width: 1280px)';

const hasMatchMedia = () => typeof window.matchMedia === 'function';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (!hasMatchMedia()) return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => hasMatchMedia() && window.matchMedia(query).matches,
    () => false,
  );
}

export function usePhone(): boolean {
  return useMediaQuery(PHONE_QUERY);
}

export function useWide(): boolean {
  return useMediaQuery(WIDE_QUERY);
}

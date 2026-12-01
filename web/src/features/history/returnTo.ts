import { useLocation } from 'react-router';
import { menuFor, pageTitle } from '../../app/menu';

// Where a detail page was opened from, so its back link returns there with the list's filters (they live in the URL).
export type ReturnState = { from?: string };

/** Link state for a link that opens a detail page from here. */
export function useReturnState(): ReturnState {
  const location = useLocation();
  return { from: `${location.pathname}${location.search}` };
}

/** The back link's target from the link state, or null when the page was opened directly. */
export function returnTarget(state: unknown, role: string): { to: string; label: string } | null {
  const from = (state as ReturnState | null)?.from;
  if (typeof from !== 'string' || !from.startsWith('/')) return null;
  const path = from.split('?')[0];
  if (/^\/hesaplar\/[^/]+$/.test(path)) return { to: from, label: 'Hareketler' };
  return { to: from, label: pageTitle(menuFor(role), path) ?? 'Geri' };
}

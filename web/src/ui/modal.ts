// Shared by Dialog and Sheet: scroll lock, inert background, focus trap.

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Locks page scroll and makes everything inert except `keep` (and their ancestors) and the toasts.
 * The returned undo also moves focus back to `restoreTo`.
 */
export function isolate(keep: (Element | null)[], restoreTo: HTMLElement | null): () => void {
  const body = document.body;
  const previousOverflow = body.style.overflow;
  body.style.overflow = 'hidden';
  const kept = keep.filter((el): el is Element => el !== null);
  const made: Element[] = [];
  const walk = (parent: Element) => {
    for (const el of Array.from(parent.children)) {
      if (kept.includes(el)) continue;
      // Anything another modal already made inert is left alone.
      if (el.hasAttribute('inert') || el.hasAttribute('data-toasts')) continue;
      if (kept.some((k) => el.contains(k))) {
        walk(el);
      } else {
        el.setAttribute('inert', '');
        made.push(el);
      }
    }
  };
  walk(body);
  return () => {
    body.style.overflow = previousOverflow;
    made.forEach((el) => el.removeAttribute('inert'));
    // Only after the background is no longer inert can the opener take focus again.
    restoreTo?.focus({ preventScroll: true });
  };
}

/** Focus trap: Tab past either end of `container` wraps to the other. */
export function wrapTab(e: { key: string; shiftKey: boolean; preventDefault(): void }, container: HTMLElement | null) {
  if (e.key !== 'Tab' || !container) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items.at(-1);
  const current = document.activeElement;
  if (!first || !last) {
    e.preventDefault();
  } else if (e.shiftKey && (current === first || current === container)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (current === last || current === container)) {
    e.preventDefault();
    first.focus();
  }
}

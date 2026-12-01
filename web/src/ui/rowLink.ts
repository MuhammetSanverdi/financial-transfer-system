import type { MouseEvent } from 'react';

// Whole-row click for table rows: forwards to the row's own link.
// A CSS stretched link needs position: relative on <tr>, which Safari ignores (every row opened the last link).
export function openRowLink(e: MouseEvent<HTMLElement>): void {
  if (e.defaultPrevented || (e.target as Element).closest('a, button, input, select, textarea, label')) return;
  // Selecting text in a row is not a click on it.
  if (window.getSelection()?.toString()) return;
  e.currentTarget.querySelector<HTMLAnchorElement>('a[href]')?.click();
}

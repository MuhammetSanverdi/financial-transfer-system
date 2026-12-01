import { useEffect, useEffectEvent, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './icons';
import { isolate, wrapTab } from './modal';
import styles from './Sheet.module.css';

type Props = {
  title: string;
  // Second line under the title, e.g. the signed-in user.
  subtitle?: string;
  onClose: () => void;
  // The control that opened the sheet; focus returns there (Safari does not focus buttons on tap).
  returnFocus?: RefObject<HTMLElement | null>;
  // Elements that stay usable above the scrim, e.g. the phone tab bar.
  keepLive?: RefObject<HTMLElement | null>[];
  // While an action runs: the close button, Escape and the scrim do nothing.
  busy?: boolean;
  // Id for the title, so content can move focus to it.
  titleId?: string;
  // What takes focus on open; the close button when it returns nothing.
  initialFocus?: () => HTMLElement | null | undefined;
  // Accessible name of the close icon, when content has its own "Kapat".
  closeLabel?: string;
  className?: string;
  children: ReactNode;
};

/** Phone bottom sheet: modal with scrim, focus trap, Escape and focus return. Mount it only while open. */
export function Sheet({
  title,
  subtitle,
  onClose,
  returnFocus,
  keepLive = [],
  busy = false,
  titleId: titleIdProp,
  initialFocus,
  closeLabel = 'Kapat',
  className,
  children,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const autoId = useId();
  const titleId = titleIdProp ?? autoId;
  const requestClose = useEffectEvent(() => {
    if (!busy) onClose();
  });
  const setUp = useEffectEvent(() => {
    const opener = returnFocus?.current ?? (document.activeElement as HTMLElement | null);
    const restore = isolate([rootRef.current, ...keepLive.map((r) => r.current)], opener);
    (initialFocus?.() ?? closeRef.current)?.focus();
    return restore;
  });

  useEffect(() => setUp(), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // A sheet opened on top of this one (a date picker in the filter sheet) closes first.
      const owner = e.target instanceof Element ? e.target.closest('[role="dialog"]') : null;
      if (owner && owner !== sheetRef.current) return;
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        requestClose();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Disabled buttons drop focus; keep it inside the sheet.
  useEffect(() => {
    if (busy) sheetRef.current?.focus();
  }, [busy]);

  return createPortal(
    <div ref={rootRef}>
      <div className={styles.scrim} aria-hidden="true" onClick={() => !busy && onClose()} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
        tabIndex={-1}
        className={[styles.sheet, className].filter(Boolean).join(' ')}
        onKeyDown={(e) => wrapTab(e, sheetRef.current)}
      >
        <span className={styles.grab} aria-hidden="true" />
        <div className={styles.head}>
          <h2 className={styles.title}>
            <span id={titleId} tabIndex={-1} className={styles.titleText}>
              {title}
            </span>
            {subtitle ? <span className={styles.sub}>{subtitle}</span> : null}
          </h2>
          <button ref={closeRef} type="button" className={styles.close} aria-label={closeLabel} disabled={busy} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

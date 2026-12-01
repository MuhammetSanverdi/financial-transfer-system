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
  className?: string;
  children: ReactNode;
};

/** Phone bottom sheet: modal with scrim, focus trap, Escape and focus return. Mount it only while open. */
export function Sheet({ title, subtitle, onClose, returnFocus, keepLive = [], className, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const requestClose = useEffectEvent(() => onClose());
  const setUp = useEffectEvent(() => {
    const opener = returnFocus?.current ?? (document.activeElement as HTMLElement | null);
    const restore = isolate([rootRef.current, ...keepLive.map((r) => r.current)], opener);
    closeRef.current?.focus();
    return restore;
  });

  useEffect(() => setUp(), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        requestClose();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return createPortal(
    <div ref={rootRef}>
      <div className={styles.scrim} aria-hidden="true" onClick={onClose} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={[styles.sheet, className].filter(Boolean).join(' ')}
        onKeyDown={(e) => wrapTab(e, sheetRef.current)}
      >
        <span className={styles.grab} aria-hidden="true" />
        <div className={styles.head}>
          <h2 className={styles.title}>
            <span id={titleId}>{title}</span>
            {subtitle ? <span className={styles.sub}>{subtitle}</span> : null}
          </h2>
          <button ref={closeRef} type="button" className={styles.close} aria-label="Kapat" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

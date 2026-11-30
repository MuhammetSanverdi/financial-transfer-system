import { useEffect, useEffectEvent, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './Dialog.module.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = {
  open: boolean;
  title: string;
  description?: string;
  // Summary rows between the description and the buttons.
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  // What gets focus on open: "cancel" for anything hard to undo, "content" for the first field of a form.
  initialFocus?: 'cancel' | 'confirm' | 'content';
  // "alertdialog" for confirmations of money or destructive actions.
  role?: 'dialog' | 'alertdialog';
  variant?: 'primary' | 'danger';
  // While the action runs: both buttons disabled, Escape and outside clicks ignored.
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Confirmation dialog. Mounted only while open so the modal effects track its lifetime. */
export function Dialog(props: Props) {
  return props.open ? <ModalDialog {...props} /> : null;
}

function ModalDialog({
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = 'Vazgeç',
  initialFocus = 'cancel',
  role = 'dialog',
  variant = 'primary',
  busy = false,
  onConfirm,
  onClose,
}: Props) {
  const scrimRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const requestClose = useEffectEvent(() => {
    if (!busy) onClose();
  });
  const focusInitial = useEffectEvent(() => {
    const first = initialFocus === 'content' ? contentRef.current?.querySelector<HTMLElement>(FOCUSABLE) : null;
    (first ?? (initialFocus === 'confirm' ? confirmRef : cancelRef).current)?.focus();
  });

  // Scroll lock, inert background, initial focus and focus restore.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    // Toasts stay reachable; anything another modal already made inert is left alone.
    const behind = Array.from(body.children).filter(
      (el) => el !== scrimRef.current && !el.hasAttribute('inert') && !el.hasAttribute('data-toasts'),
    );
    behind.forEach((el) => el.setAttribute('inert', ''));
    focusInitial();
    return () => {
      body.style.overflow = previousOverflow;
      behind.forEach((el) => el.removeAttribute('inert'));
      // Only after the background is no longer inert can the opener take focus again.
      opener?.focus({ preventScroll: true });
    };
  }, []);

  // A control inside that handled Escape itself (an open Select) marks it with preventDefault.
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

  // The confirm button turns disabled while busy; keep focus inside instead of letting it fall to <body>.
  useEffect(() => {
    if (busy) dialogRef.current?.focus();
  }, [busy]);

  // Focus trap: Tab past either end wraps to the other.
  function onKeyDown(e: ReactKeyboardEvent) {
    if (e.key !== 'Tab') return;
    const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items.at(-1);
    const current = document.activeElement;
    if (!first || !last) {
      e.preventDefault();
    } else if (e.shiftKey && (current === first || current === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (current === last || current === dialogRef.current)) {
      e.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div ref={scrimRef} className={styles.scrim} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        aria-busy={busy || undefined}
        tabIndex={-1}
        className={styles.dialog}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {description ? (
          <p id={descId} className={styles.description}>
            {description}
          </p>
        ) : null}
        {children ? (
          <div ref={contentRef} className={styles.content}>
            {children}
          </div>
        ) : null}
        <div className={styles.actions}>
          <Button ref={cancelRef} size="lg" className={styles.cancel} disabled={busy} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button ref={confirmRef} size="lg" variant={variant} className={styles.confirm} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

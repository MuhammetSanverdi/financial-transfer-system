import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './icons';
import { isolate, wrapTab } from './modal';
import { Sheet } from './Sheet';
import { usePhone } from './usePhone';
import styles from './StepModal.module.css';

type Props = {
  // Heading of the current step; the modal is labelled by it.
  title: string;
  titleId: string;
  onClose: () => void;
  // The button that opened the modal; focus returns there.
  returnFocus: RefObject<HTMLElement | null>;
  // While an action runs: close button, Escape and scrim do nothing.
  busy?: boolean;
  // What takes focus on open; the close button when it returns nothing.
  initialFocus?: () => HTMLElement | null | undefined;
  children: ReactNode;
};

// Steps have their own "Kapat" button; the icon gets a distinct name.
const CLOSE_LABEL = 'Pencereyi kapat';

/** Multi-step modal: a centered dialog, a bottom sheet under 640px. Mount it only while open. */
export function StepModal(props: Props) {
  const phone = usePhone();
  // Picked once per opening: switching frames mid-flow would remount the content and lose its state.
  const [asSheet] = useState(phone);
  if (asSheet) {
    const { children, ...rest } = props;
    return (
      <Sheet {...rest} closeLabel={CLOSE_LABEL} className={styles.sheet}>
        {children}
      </Sheet>
    );
  }
  return <CenteredModal {...props} />;
}

function CenteredModal({ title, titleId, onClose, returnFocus, busy = false, initialFocus, children }: Props) {
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const requestClose = useEffectEvent(() => {
    if (!busy) onClose();
  });
  const setUp = useEffectEvent(() => {
    const restore = isolate([scrimRef.current], returnFocus.current);
    (initialFocus?.() ?? closeRef.current)?.focus();
    return restore;
  });

  useEffect(() => setUp(), []);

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

  // Disabled buttons drop focus; keep it inside the modal.
  useEffect(() => {
    if (busy) panelRef.current?.focus();
  }, [busy]);

  return createPortal(
    <div ref={scrimRef} className={styles.scrim} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
        tabIndex={-1}
        className={styles.panel}
        onKeyDown={(e) => wrapTab(e, panelRef.current)}
      >
        <div className={styles.head}>
          <h2 id={titleId} tabIndex={-1} className={styles.title}>
            {title}
          </h2>
          <button ref={closeRef} type="button" className={styles.close} aria-label={CLOSE_LABEL} disabled={busy} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

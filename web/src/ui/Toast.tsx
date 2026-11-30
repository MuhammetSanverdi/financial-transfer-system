import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose, IconOk, IconWarn } from './icons';
import styles from './Toast.module.css';

type Kind = 'success' | 'error';
export type ToastOptions = { detail?: string };
type ToastItem = { id: number; kind: Kind; message: string; detail?: string };
type ToastApi = {
  success: (message: string, options?: ToastOptions) => void;
  error: (message: string, options?: ToastOptions) => void;
};

const ToastContext = createContext<ToastApi | null>(null);
// Errors stay until closed: the user has to notice them.
const LIFETIME: Record<Kind, number | null> = { success: 4000, error: null };
const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  // Synchronous copy so several pushes in one tick see each other.
  const itemsRef = useRef<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    itemsRef.current = itemsRef.current.filter((t) => t.id !== id);
    setItems(itemsRef.current);
  }, []);

  const push = useCallback(
    (kind: Kind, message: string, options?: ToastOptions) => {
      const id = nextId.current++;
      const next = [...itemsRef.current, { id, kind, message, detail: options?.detail }];
      // Drop the oldest beyond the limit, with their timers.
      next.slice(0, -MAX_VISIBLE).forEach((t) => {
        clearTimeout(timers.current.get(t.id));
        timers.current.delete(t.id);
      });
      itemsRef.current = next.slice(-MAX_VISIBLE);
      setItems(itemsRef.current);
      const life = LIFETIME[kind];
      if (life !== null) timers.current.set(id, setTimeout(() => dismiss(id), life));
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearTimeout);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({ success: (m, o) => push('success', m, o), error: (m, o) => push('error', m, o) }),
    [push],
  );

  function renderToast(t: ToastItem) {
    return (
      <div key={t.id} className={styles.toast} data-kind={t.kind}>
        <span className={styles.icon}>{t.kind === 'error' ? <IconWarn /> : <IconOk />}</span>
        <span className={styles.text}>
          <b className={styles.message}>{t.message}</b>
          {t.detail ? <span className={styles.detail}>{t.detail}</span> : null}
        </span>
        <button type="button" className={styles.close} aria-label="Bildirimi kapat" onClick={() => dismiss(t.id)}>
          <IconClose />
        </button>
      </div>
    );
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Persistent live regions on <body>, so an open Dialog does not make them inert.
          Errors are announced assertively, successes politely. */}
      {createPortal(
        <div className={styles.region} data-toasts="">
          <div role="alert" aria-live="assertive" className={styles.list}>
            {items.filter((t) => t.kind === 'error').map(renderToast)}
          </div>
          <div role="status" aria-live="polite" className={styles.list}>
            {items.filter((t) => t.kind === 'success').map(renderToast)}
          </div>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

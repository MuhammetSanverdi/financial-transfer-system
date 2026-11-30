import { useEffect, useEffectEvent, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import styles from './Popover.module.css';

type Props = HTMLAttributes<HTMLDivElement> & {
  // The trigger the layer hangs from; clicks on it never count as outside.
  anchorRef: RefObject<HTMLElement | null>;
  // Outside pointer-down closes the layer without moving focus.
  onDismiss: () => void;
  gap?: number;
  children: ReactNode;
};

/**
 * Solid floating layer portalled to <body> with fixed coordinates, so panels with overflow never clip it.
 * Opens below the trigger at its width, flips above when there is no room, and follows scroll and resize.
 */
export function Popover({ anchorRef, onDismiss, gap = 6, className, children, ...rest }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useEffectEvent(onDismiss);

  useLayoutEffect(() => {
    function place() {
      const anchor = anchorRef.current;
      const pop = ref.current;
      if (!anchor || !pop) return;
      const r = anchor.getBoundingClientRect();
      pop.style.minWidth = `${r.width}px`;
      const h = pop.offsetHeight;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const below = window.innerHeight - 8 - (r.bottom + gap);
      const above = r.top - gap - 8;
      const top = h <= below || below >= above ? r.bottom + gap : r.top - gap - Math.min(h, above);
      pop.style.maxHeight = `${Math.max(120, Math.floor(Math.max(below, above)))}px`;
      pop.style.top = `${Math.round(top)}px`;
      pop.style.left = `${Math.round(Math.max(8, Math.min(r.left, vw - 8 - pop.offsetWidth)))}px`;
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef, gap]);

  useEffect(() => {
    function onPointer(e: PointerEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      dismiss();
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [anchorRef]);

  return createPortal(
    <div {...rest} ref={ref} className={[styles.pop, className].filter(Boolean).join(' ')}>
      {children}
    </div>,
    document.body,
  );
}

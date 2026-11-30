import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import fieldStyles from './Field.module.css';
import { IconCheck, IconChevron } from './icons';
import { Popover } from './Popover';
import styles from './Select.module.css';

export type SelectOption = {
  value: string;
  label: string;
  // Secondary text on the right, e.g. an account balance.
  meta?: string;
};

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  id?: string;
  error?: string | null;
  hint?: string;
  disabled?: boolean;
};

// Typeahead key that ignores Turkish letters and accents ("ü" matches "u", "İ" matches "i").
function foldTr(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/**
 * Select-only combobox (WAI-ARIA APG): focus stays on the trigger and the current option is
 * `aria-activedescendant`. Arrows / Home / End / PageUp / PageDown move, Enter or Space picks,
 * Escape closes, letters type ahead.
 */
export function Select({ label, value, onChange, options, placeholder, id: idProp, error, hint, disabled }: Props) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const optId = (i: number) => `${id}-opt-${i}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const current = options[selectedIndex];
  const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;

  function openAt(i: number) {
    setActive(options.length > 0 ? Math.max(0, i) : -1);
    setOpen(true);
  }
  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }
  function pick(i: number) {
    const option = options[i];
    close();
    if (option && option.value !== value) onChange(option.value);
  }

  useLayoutEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(`${id}-opt-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, id]);

  function typeahead(key: string, now: number): number {
    const t = typed.current;
    const fresh = now - t.at > 700;
    t.at = now;
    const find = (query: string, from: number) => {
      const q = foldTr(query);
      for (let k = 0; k < options.length; k++) {
        const i = (from + k) % options.length;
        if (foldTr(options[i].label).startsWith(q)) return i;
      }
      return -1;
    };
    const start = active < 0 ? 0 : active;
    if (!fresh) {
      const hit = find(t.text + key, start);
      if (hit >= 0) {
        t.text += key;
        return hit;
      }
    }
    t.text = key;
    return find(key, start + 1);
  }

  function onKeyDown(e: KeyboardEvent) {
    const last = options.length - 1;
    const isChar = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openAt(selectedIndex);
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        openAt(e.key === 'Home' ? 0 : last);
      } else if (isChar) {
        const hit = typeahead(e.key, e.timeStamp);
        openAt(hit >= 0 ? hit : selectedIndex);
      }
      return;
    }
    const to = (i: number) => {
      e.preventDefault();
      if (last < 0) return;
      setActive(Math.max(0, Math.min(last, i)));
    };
    if (e.key === 'ArrowDown') to(active + 1);
    else if (e.key === 'ArrowUp') to(active - 1);
    else if (e.key === 'Home') to(0);
    else if (e.key === 'End') to(last);
    else if (e.key === 'PageDown') to(active + 10);
    else if (e.key === 'PageUp') to(active - 10);
    else if (e.key === 'Enter' || (e.key === ' ' && e.timeStamp - typed.current.at > 700)) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape') {
      // preventDefault tells an enclosing Dialog this Escape was handled.
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') close(false);
    else if (isChar || e.key === ' ') {
      e.preventDefault();
      const hit = typeahead(e.key, e.timeStamp);
      if (hit >= 0) setActive(hit);
    }
  }

  return (
    <div className={fieldStyles.field}>
      <label id={labelId} htmlFor={id} className={fieldStyles.label}>
        {label}
      </label>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 && active < options.length ? optId(active) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={styles.trigger}
        onClick={() => (open ? close() : openAt(selectedIndex))}
        onKeyDown={onKeyDown}
        // Firefox clicks a button on Space keyup even after keydown was handled.
        onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
      >
        {current ? (
          <>
            <span className={styles.value}>{current.label}</span>
            {current.meta ? <span className={styles.meta}>{current.meta}</span> : null}
          </>
        ) : (
          <span className={`${styles.value} ${styles.placeholder}`}>{placeholder ?? ''}</span>
        )}
        <IconChevron />
      </button>
      {open ? (
        <Popover anchorRef={buttonRef} onDismiss={() => close(false)}>
          <div id={listId} role="listbox" aria-labelledby={labelId} className={styles.list}>
            {options.map((o, i) => (
              <div
                key={o.value}
                id={optId(i)}
                role="option"
                aria-selected={i === selectedIndex}
                data-active={i === active || undefined}
                className={styles.option}
                onMouseDown={(e) => e.preventDefault()} // keep focus on the combobox
                onClick={() => pick(i)}
              >
                <span className={styles.check} aria-hidden="true">
                  {i === selectedIndex ? <IconCheck /> : null}
                </span>
                <span className={styles.value}>{o.label}</span>
                {o.meta ? <span className={styles.meta}>{o.meta}</span> : null}
              </div>
            ))}
          </div>
          <p className={styles.foot} aria-hidden="true">
            ↑↓ gez · Enter seç · Esc kapat
          </p>
        </Popover>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className={fieldStyles.error}>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className={fieldStyles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

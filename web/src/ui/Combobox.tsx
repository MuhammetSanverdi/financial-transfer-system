import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import fieldStyles from './Field.module.css';
import { IconCheck, IconClose, IconSearch } from './icons';
import { Popover } from './Popover';
import type { SelectOption } from './Select';
import selectStyles from './Select.module.css';
import styles from './Combobox.module.css';

type Props = {
  label: string;
  // The picked option; its label fills the input while the user is not typing.
  selected: SelectOption | null;
  options: readonly SelectOption[];
  // Called with the trimmed text, debounced.
  onSearch: (text: string) => void;
  onSelect: (option: SelectOption) => void;
  // Shows the clear (×) button while something is picked.
  onClear?: () => void;
  clearLabel?: string;
  placeholder?: string;
  loading?: boolean;
  loadError?: string | null;
  debounceMs?: number;
  id?: string;
};

/**
 * Editable combobox with a list popup (WAI-ARIA APG): the input is the search box, focus stays in it,
 * and the current option is `aria-activedescendant`. Up/Down move, Enter picks, Escape closes.
 */
export function Combobox({
  label,
  selected,
  options,
  onSearch,
  onSelect,
  onClear,
  clearLabel = 'Seçimi temizle',
  placeholder,
  loading = false,
  loadError = null,
  debounceMs = 300,
  id: idProp,
}: Props) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const listId = `${id}-list`;
  const optId = (i: number) => `${id}-opt-${i}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // null = not typing, the input shows the selected label.
  const [query, setQuery] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sent = useRef('');

  const activeIndex = active < options.length ? active : -1;
  const busy = loading || waiting;

  function emit(text: string) {
    clearTimeout(timer.current);
    setWaiting(false);
    if (text === sent.current) return;
    sent.current = text;
    onSearch(text);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function type(text: string) {
    setQuery(text);
    setActive(-1);
    setOpen(true);
    clearTimeout(timer.current);
    setWaiting(text.trim() !== sent.current);
    timer.current = setTimeout(() => emit(text.trim()), debounceMs);
  }

  function close() {
    setOpen(false);
    setActive(-1);
    setQuery(null);
    emit('');
  }

  function pick(i: number) {
    const option = options[i];
    close();
    if (option && option.value !== selected?.value) onSelect(option);
  }

  function clear() {
    close();
    onClear?.();
    inputRef.current?.focus();
  }

  useLayoutEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(optId(activeIndex))?.scrollIntoView?.({ block: 'nearest' });
  });

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const last = options.length - 1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (last < 0) return;
      const next = e.key === 'ArrowDown' ? activeIndex + 1 : activeIndex < 0 ? last : activeIndex - 1;
      setActive(Math.max(0, Math.min(last, next)));
    } else if (e.key === 'Enter' && open) {
      // Never submits the surrounding form while the list is open.
      e.preventDefault();
      if (activeIndex >= 0) pick(activeIndex);
    } else if (e.key === 'Escape' && (open || query !== null)) {
      // preventDefault tells an enclosing Dialog this Escape was handled.
      e.preventDefault();
      close();
    }
  }

  function onBlur(e: FocusEvent) {
    if (!boxRef.current?.contains(e.relatedTarget as Node | null)) close();
  }

  let status: string | null = null;
  if (loadError) status = loadError;
  else if (busy && options.length === 0) status = 'Aranıyor…';
  else if (!busy && options.length === 0) status = 'Sonuç yok';

  return (
    <div className={fieldStyles.field}>
      <label htmlFor={id} className={fieldStyles.label}>
        {label}
      </label>
      <div ref={boxRef} className={`${fieldStyles.box} ${styles.box}`} onBlur={onBlur}>
        <span className={styles.icon}>
          <IconSearch />
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? optId(activeIndex) : undefined}
          className={fieldStyles.input}
          placeholder={placeholder}
          value={query ?? selected?.label ?? ''}
          onChange={(e) => type(e.target.value)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {selected && onClear ? (
          <button type="button" className={styles.clear} aria-label={clearLabel} onClick={clear}>
            <IconClose size={16} />
          </button>
        ) : null}
      </div>
      {open ? (
        <Popover anchorRef={boxRef} onDismiss={close}>
          <div id={listId} role="listbox" aria-label={label} className={`${selectStyles.list} ${styles.list}`}>
            {options.map((o, i) => (
              <div
                key={o.value}
                id={optId(i)}
                role="option"
                aria-selected={o.value === selected?.value}
                data-active={i === activeIndex || undefined}
                className={selectStyles.option}
                onMouseDown={(e) => e.preventDefault()} // keep focus in the input
                onClick={() => pick(i)}
              >
                <span className={selectStyles.check} aria-hidden="true">
                  {o.value === selected?.value ? <IconCheck /> : null}
                </span>
                <span className={selectStyles.value}>{o.label}</span>
                {o.meta ? <span className={selectStyles.meta}>{o.meta}</span> : null}
              </div>
            ))}
          </div>
          {status ? (
            <p role="status" className={styles.status} data-error={loadError ? true : undefined}>
              {status}
            </p>
          ) : (
            <p className={selectStyles.foot} aria-hidden="true">
              ↑↓ gez · Enter seç · Esc kapat
            </p>
          )}
        </Popover>
      ) : null}
    </div>
  );
}

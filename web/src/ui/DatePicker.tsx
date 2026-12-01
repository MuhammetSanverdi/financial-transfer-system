import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { isBusinessDate, toBusinessDate } from '../lib/dates';
import fieldStyles from './Field.module.css';
import { IconCalendar, IconLeft, IconRight } from './icons';
import { Popover } from './Popover';
import { Sheet } from './Sheet';
import { usePhone } from './usePhone';
import styles from './DatePicker.module.css';

// A plain calendar day (m is 0-based); UTC arithmetic keeps DST out of it.
type Day = { y: number; m: number; d: number };

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (x: Day) => `${x.y}-${pad(x.m + 1)}-${pad(x.d)}`;
const fromUtc = (t: number): Day => {
  const x = new Date(t);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() };
};
const parse = (iso: string): Day | null => {
  if (!isBusinessDate(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m: m - 1, d };
};
const addDays = (x: Day, n: number) => fromUtc(Date.UTC(x.y, x.m, x.d + n));
// Same day number in another month, clamped to its length (31 Ocak + 1 ay = 28 Şubat).
function addMonths(x: Day, n: number): Day {
  const first = fromUtc(Date.UTC(x.y, x.m + n, 1));
  const last = new Date(Date.UTC(first.y, first.m + 1, 0)).getUTCDate();
  return { ...first, d: Math.min(x.d, last) };
}
// Monday = 0 … Sunday = 6.
const weekday = (x: Day) => (new Date(Date.UTC(x.y, x.m, x.d)).getUTCDay() + 6) % 7;

const MONTHS = Array.from({ length: 12 }, (_, m) =>
  new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, m, 1)),
);
// 1 Jan 2024 was a Monday.
const weekdayNames = (style: 'short' | 'long') =>
  Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat('tr-TR', { weekday: style, timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + i)));
const DAYS_SHORT = weekdayNames('short');
const DAYS_LONG = weekdayNames('long');
const longName = (x: Day) => `${x.d} ${MONTHS[x.m]} ${x.y} ${DAYS_LONG[weekday(x)]}`;

// The 6×7 grid, starting on the Monday on or before the 1st.
function monthCells(y: number, m: number): Day[] {
  const first = { y, m, d: 1 };
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

type Props = {
  label: string;
  // yyyy-MM-dd or '' when not set.
  value: string;
  onChange: (value: string) => void;
  id?: string;
  error?: string | null;
  hint?: string;
  // yyyy-MM-dd bounds; days outside cannot be picked.
  min?: string;
  max?: string;
};

/**
 * Date picker: a Monday-first calendar in a popover (a bottom sheet under 640px). Picking a day commits it.
 * Arrows move by day/week, PageUp/PageDown by month, Home/End to the week's ends, Escape closes.
 */
export function DatePicker({ label, value, onChange, id: idProp, error, hint, min, max }: Props) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const day = parse(value);
  // An impossible URL date is shown as is, next to its error.
  const shown = day ? `${pad(day.d)}.${pad(day.m + 1)}.${day.y}` : value;
  const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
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
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={styles.trigger}
        onClick={() => setOpen((o) => !o)}
      >
        <IconCalendar />
        <span id={valueId} className={shown ? styles.value : `${styles.value} ${styles.placeholder}`}>
          {shown || 'gg.aa.yyyy'}
        </span>
      </button>
      {open ? (
        <Calendar
          label={label}
          value={value}
          min={min}
          max={max}
          phone={phone}
          anchorRef={buttonRef}
          onClose={close}
          onPick={(next) => {
            close(true);
            if (next !== value) onChange(next);
          }}
        />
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

type CalendarProps = {
  label: string;
  value: string;
  min?: string;
  max?: string;
  phone: boolean;
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: (restoreFocus: boolean) => void;
  onPick: (value: string) => void;
};

/** Mounted while open, so every opening starts from the current value. */
function Calendar({ label, value, min, max, phone, anchorRef, onClose, onPick }: CalendarProps) {
  const selected = parse(value);
  // Istanbul business day, like the API's dates.
  const [today] = useState(() => parse(toBusinessDate(new Date())) as Day);
  const [focus, setFocus] = useState<Day>(() => selected ?? today);
  const [view, setView] = useState(() => ({ y: focus.y, m: focus.m }));
  // Desktop: the chosen day takes focus on open; the phone sheet focuses its close button.
  const moveFocus = useRef(!phone);
  const gridRef = useRef<HTMLDivElement>(null);
  const minDay = min && isBusinessDate(min) ? min : null;
  const maxDay = max && isBusinessDate(max) ? max : null;
  const blocked = (x: Day) => (minDay !== null && toIso(x) < minDay) || (maxDay !== null && toIso(x) > maxDay);

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${toIso(focus)}"]`)?.focus();
  }, [focus, view]);

  function focusDay(next: Day) {
    moveFocus.current = true;
    setFocus(next);
    if (next.y !== view.y || next.m !== view.m) setView({ y: next.y, m: next.m });
  }

  function shiftView(n: number) {
    const next = addMonths({ ...view, d: 1 }, n);
    setView({ y: next.y, m: next.m });
    setFocus((f) => addMonths(f, n));
  }

  function onGridKey(e: KeyboardEvent) {
    const moves: Record<string, () => Day> = {
      ArrowRight: () => addDays(focus, 1),
      ArrowLeft: () => addDays(focus, -1),
      ArrowDown: () => addDays(focus, 7),
      ArrowUp: () => addDays(focus, -7),
      Home: () => addDays(focus, -weekday(focus)),
      End: () => addDays(focus, 6 - weekday(focus)),
      PageDown: () => addMonths(focus, 1),
      PageUp: () => addMonths(focus, -1),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    focusDay(move());
  }

  const monthTitle = `${MONTHS[view.m]} ${view.y}`;
  const cells = monthCells(view.y, view.m);

  const head = (
    <div className={styles.head}>
      <button type="button" className={styles.nav} aria-label="Önceki ay" onClick={() => shiftView(-1)}>
        <IconLeft />
      </button>
      <b aria-live="polite">{monthTitle}</b>
      <button type="button" className={styles.nav} aria-label="Sonraki ay" onClick={() => shiftView(1)}>
        <IconRight />
      </button>
    </div>
  );

  const grid = (
    <div ref={gridRef} role="grid" aria-label={monthTitle} className={styles.grid} onKeyDown={onGridKey}>
      <div role="row" className={styles.row}>
        {DAYS_SHORT.map((d, i) => (
          <span key={d} role="columnheader" className={styles.wd}>
            <abbr title={DAYS_LONG[i]}>{d}</abbr>
          </span>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, r) => (
        <div key={r} role="row" className={styles.row}>
          {cells.slice(r * 7, r * 7 + 7).map((c) => {
            const iso = toIso(c);
            const off = blocked(c);
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                data-day={iso}
                aria-label={longName(c)}
                aria-selected={iso === value}
                aria-current={iso === toIso(today) ? 'date' : undefined}
                aria-disabled={off || undefined}
                data-out={c.m !== view.m || undefined}
                tabIndex={iso === toIso(focus) ? 0 : -1}
                className={styles.day}
                onClick={() => {
                  if (!off) onPick(iso);
                }}
              >
                {c.d}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  const foot = (
    <div className={styles.foot}>
      <button type="button" className={styles.action} disabled={blocked(today)} onClick={() => onPick(toIso(today))}>
        Bugün
      </button>
      <button type="button" className={styles.action} disabled={value === ''} onClick={() => onPick('')}>
        Temizle
      </button>
    </div>
  );

  if (phone) {
    return (
      <Sheet title={label} returnFocus={anchorRef} onClose={() => onClose(false)} className={styles.sheet}>
        {head}
        {grid}
        {foot}
      </Sheet>
    );
  }

  // Non-modal: Tab cycles inside, Escape closes and returns to the trigger.
  function onPopKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    } else if (e.key === 'Tab') {
      const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled])')).filter((el) => el.tabIndex >= 0);
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i === 0) {
        e.preventDefault();
        all.at(-1)?.focus();
      } else if (!e.shiftKey && i === all.length - 1) {
        e.preventDefault();
        all[0]?.focus();
      }
    }
  }

  return (
    <Popover anchorRef={anchorRef} onDismiss={() => onClose(false)} role="dialog" aria-label={label} className={styles.pop} onKeyDown={onPopKey}>
      {head}
      {grid}
      {foot}
    </Popover>
  );
}

import { currencyLabels, transactionStatusLabels, transactionTypeLabels, type Currency } from '../../lib/labels';
import { formatAmount, parseAmount } from '../../lib/money';
import { IconClose } from '../../ui/icons';
import { emptyFilter, SORT_LABELS, type HistoryFilter } from './historyFilter';
import styles from './ActiveFilterChips.module.css';

export type FilterChip = { key: string; label: string; patch: Partial<HistoryFilter> };

// "2026-11-05" → "05.11.2026"
const showDate = (day: string) => day.split('-').reverse().join('.');

function showAmount(value: string, currency?: Currency): string {
  const parsed = parseAmount(value);
  const text = parsed.ok ? formatAmount(parsed.value) : value;
  return currency ? `${text} ${currencyLabels[currency]}` : text;
}

/** One removable chip per active filter; the type is left out where a segment already shows it. */
export function filterChips(filter: HistoryFilter, { currency, includeType = false }: { currency?: Currency; includeType?: boolean } = {}): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filter.from) chips.push({ key: 'from', label: `Başlangıç: ${showDate(filter.from)}`, patch: { from: '' } });
  if (filter.to) chips.push({ key: 'to', label: `Bitiş: ${showDate(filter.to)}`, patch: { to: '' } });
  if (includeType && filter.type) chips.push({ key: 'type', label: `Tür: ${transactionTypeLabels[filter.type]}`, patch: { type: '' } });
  if (filter.status) chips.push({ key: 'status', label: `Durum: ${transactionStatusLabels[filter.status]}`, patch: { status: '' } });
  if (filter.min) chips.push({ key: 'min', label: `En az ${showAmount(filter.min, currency)}`, patch: { min: '' } });
  if (filter.max) chips.push({ key: 'max', label: `En çok ${showAmount(filter.max, currency)}`, patch: { max: '' } });
  if (filter.sort !== emptyFilter.sort || filter.dir !== emptyFilter.dir)
    chips.push({ key: 'sort', label: `Sıralama: ${SORT_LABELS[`${filter.sort}-${filter.dir}`]}`, patch: { sort: emptyFilter.sort, dir: emptyFilter.dir } });
  return chips;
}

type Props = {
  filter: HistoryFilter;
  currency?: Currency;
  onChange: (next: HistoryFilter) => void;
  // "Tümünü temizle"; the page decides what else it clears (e.g. the admin's customer scope stays).
  onClear: () => void;
};

export function ActiveFilterChips({ filter, currency, onChange, onClear }: Props) {
  const chips = filterChips(filter, { currency });
  if (chips.length === 0) return null;
  return (
    <div className={styles.chips} role="group" aria-label="Etkin filtreler">
      {chips.map((c) => (
        <span key={c.key} className={`${styles.chip} num`}>
          {c.label}
          <button type="button" className={styles.remove} aria-label={`${c.label} filtresini kaldır`} onClick={() => onChange({ ...filter, ...c.patch })}>
            <IconClose size={14} />
          </button>
        </span>
      ))}
      <button type="button" className={styles.clear} onClick={onClear}>
        Tümünü temizle
      </button>
    </div>
  );
}

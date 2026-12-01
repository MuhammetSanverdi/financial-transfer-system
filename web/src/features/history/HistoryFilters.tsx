import { useState, type KeyboardEvent, type Ref, type RefObject } from 'react';
import { currencyLabels, transactionStatusLabels, type Currency } from '../../lib/labels';
import { formatAmount, parseAmount } from '../../lib/money';
import { Button } from '../../ui/Button';
import { DatePicker } from '../../ui/DatePicker';
import { Field } from '../../ui/Field';
import { IconFilter } from '../../ui/icons';
import { Segmented } from '../../ui/Segmented';
import { Select, type SelectOption } from '../../ui/Select';
import { Sheet } from '../../ui/Sheet';
import { emptyFilter, SORT_LABELS, STATUSES, writeFilter, type FilterErrors, type HistoryFilter } from './historyFilter';
import styles from './HistoryFilters.module.css';

const statusOptions: SelectOption[] = [
  { value: '', label: 'Tümü' },
  ...STATUSES.map((s) => ({ value: s, label: transactionStatusLabels[s] })),
];

const sortOptions: SelectOption[] = Object.entries(SORT_LABELS).map(([value, label]) => ({ value, label }));

const typeOptions = [
  { value: '', label: 'Tümü' },
  { value: 'Transfer', label: 'Transfer' },
  { value: 'Deposit', label: 'Yatırma' },
  { value: 'Withdrawal', label: 'Çekme' },
] as const satisfies readonly { value: HistoryFilter['type']; label: string }[];

type Draft = { min: string; max: string };
type AmountKey = 'min' | 'max';

// URL amounts are canonical ("1250.5"); the field shows them the Turkish way.
function showAmount(value: string): string {
  const parsed = parseAmount(value);
  return parsed.ok ? formatAmount(parsed.value) : value;
}

function toDraft(f: HistoryFilter): Draft {
  return { min: showAmount(f.min), max: showAmount(f.max) };
}

// How many panel controls differ from the default, for the "Filtrele" badge; the type has its own segment.
export function activeFilterCount(filter: HistoryFilter): number {
  const fields = (['from', 'to', 'status', 'min', 'max'] as const).filter((k) => filter[k] !== '').length;
  const sorted = filter.sort !== emptyFilter.sort || filter.dir !== emptyFilter.dir ? 1 : 0;
  return fields + sorted;
}

/** "Tümü / Transfer / Yatırma / Çekme": the type filter, always on screen. */
export function TypeSegment({ filter, onChange, fill }: { filter: HistoryFilter; onChange: (next: HistoryFilter) => void; fill?: boolean }) {
  return (
    <Segmented
      label="İşlem türü"
      value={filter.type}
      options={typeOptions}
      fill={fill}
      onChange={(type) => onChange({ ...filter, type })}
    />
  );
}

type ButtonProps = { count: number; expanded?: boolean; onClick: () => void; className?: string; ref?: Ref<HTMLButtonElement> };

/** Opens the filter panel or sheet; the badge counts the active filters in it. */
export function FilterButton({ count, expanded, onClick, className, ref }: ButtonProps) {
  return (
    <Button
      ref={ref}
      className={[styles.filterButton, className].filter(Boolean).join(' ')}
      aria-haspopup={expanded === undefined ? 'dialog' : undefined}
      aria-expanded={expanded}
      aria-label={count > 0 ? `Filtrele, ${count} etkin` : 'Filtrele'}
      onClick={onClick}
    >
      <IconFilter />
      <span className={styles.filterLabel}>Filtrele</span>
      {count > 0 ? (
        <span className={`${styles.badge} num`} aria-hidden="true">
          {count}
        </span>
      ) : null}
    </Button>
  );
}

type Props = {
  filter: HistoryFilter;
  errors: FilterErrors;
  // Without one (all accounts) the amount fields carry no currency suffix.
  currency?: Currency;
  onChange: (next: HistoryFilter) => void;
  // sheet: a phone bottom sheet, mounted while open; panel: the fields in place.
  mode: 'sheet' | 'panel';
  onClose?: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  // Panel with its own "Filtreler" heading and "Temizle" (the wide account page's side column).
  titled?: boolean;
};

/** Dates, status, amounts and sort. Selects and dates apply at once; amounts on blur or Enter, so typing does not fire a request per key. */
export function HistoryFilters({ filter, errors, currency, onChange, mode, onClose, returnFocus, titled = false }: Props) {
  const [draft, setDraft] = useState(() => toDraft(filter));
  const [amountErrors, setAmountErrors] = useState<Partial<Record<AmountKey, string>>>({});

  // Back button, a removed chip or "Tümünü temizle" changed the URL: drop the drafts.
  const urlKey = [filter.from, filter.to, filter.min, filter.max].join('|');
  const [syncedKey, setSyncedKey] = useState(urlKey);
  if (syncedKey !== urlKey) {
    setSyncedKey(urlKey);
    setDraft(toDraft(filter));
    setAmountErrors({});
  }

  function apply(patch: Partial<HistoryFilter>) {
    const next = { ...filter, ...patch };
    if (writeFilter(next).toString() !== writeFilter(filter).toString()) onChange(next);
  }

  function changeAmount(key: AmountKey, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
    setAmountErrors((e) => ({ ...e, [key]: undefined }));
  }

  // The URL value for a typed amount, or null (and the field's error) when it does not parse.
  function amountPatch(key: AmountKey): Partial<HistoryFilter> | null {
    const text = draft[key].trim();
    if (text === '') return { [key]: '' };
    const parsed = parseAmount(text);
    if (!parsed.ok) {
      setAmountErrors((e) => ({ ...e, [key]: parsed.message }));
      return null;
    }
    return { [key]: String(parsed.value) };
  }

  function commitAmount(key: AmountKey) {
    const patch = amountPatch(key);
    if (patch) apply(patch);
  }

  // Closing the sheet applies both amounts at once; a focused field gets no blur when the sheet unmounts.
  // "Sonuçları göster" stays open on a bad amount so its error is seen; Escape and the icon still close.
  function closeSheet(keepOnError = false) {
    const min = amountPatch('min');
    const max = amountPatch('max');
    apply({ ...min, ...max });
    if (keepOnError && (!min || !max)) return;
    onClose?.();
  }

  const onAmountKey = (key: AmountKey) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitAmount(key);
  };

  const suffix = currency ? currencyLabels[currency] : undefined;
  const panelDefault = activeFilterCount(filter) === 0;
  // Clears the panel's own controls; the type segment and the page's scope stay.
  const clearPanel = () => onChange({ ...emptyFilter, type: filter.type });

  const grid = (
    <div className={styles.grid}>
      <DatePicker
        label="Başlangıç"
        value={filter.from}
        max={filter.to || undefined}
        onChange={(v) => apply({ from: v })}
        error={errors.from}
      />
      <DatePicker
        label="Bitiş"
        value={filter.to}
        min={filter.from || undefined}
        onChange={(v) => apply({ to: v })}
        error={errors.to}
      />
      <Select
        label="Durum"
        value={filter.status}
        options={statusOptions}
        onChange={(v) => apply({ status: v as HistoryFilter['status'] })}
      />
      <Select
        label="Sıralama"
        value={`${filter.sort}-${filter.dir}`}
        options={sortOptions}
        onChange={(v) => {
          const [sort, dir] = v.split('-') as [HistoryFilter['sort'], HistoryFilter['dir']];
          apply({ sort, dir });
        }}
      />
      <Field
        label="En az tutar"
        inputMode="decimal"
        autoComplete="off"
        value={draft.min}
        suffix={suffix}
        onChange={(v) => changeAmount('min', v)}
        onBlur={() => commitAmount('min')}
        onKeyDown={onAmountKey('min')}
        error={amountErrors.min ?? errors.min}
      />
      <Field
        label="En çok tutar"
        inputMode="decimal"
        autoComplete="off"
        value={draft.max}
        suffix={suffix}
        onChange={(v) => changeAmount('max', v)}
        onBlur={() => commitAmount('max')}
        onKeyDown={onAmountKey('max')}
        error={amountErrors.max ?? errors.max}
      />
    </div>
  );

  if (mode === 'sheet') {
    return (
      <Sheet title="Filtrele" onClose={() => closeSheet()} returnFocus={returnFocus}>
        {grid}
        <div className={styles.sheetActions}>
          {panelDefault ? null : (
            <button type="button" className={styles.clear} onClick={clearPanel}>
              Temizle
            </button>
          )}
          <Button variant="primary" size="lg" onClick={() => closeSheet(true)}>
            Sonuçları göster
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <section className={titled ? `${styles.panel} ${styles.titled}` : styles.panel} aria-label={titled ? undefined : 'Filtreler'} aria-labelledby={titled ? 'history-filters-title' : undefined}>
      {titled ? (
        <div className={styles.panelHead}>
          <h2 id="history-filters-title" className={styles.panelTitle}>
            Filtreler
          </h2>
          {panelDefault ? null : (
            <button type="button" className={styles.clear} onClick={clearPanel}>
              Temizle
            </button>
          )}
        </div>
      ) : null}
      {grid}
    </section>
  );
}

import { useRef, useState, type KeyboardEvent } from 'react';
import { currencyLabels, transactionStatusLabels, transactionTypeLabels, type Currency } from '../../lib/labels';
import { formatAmount, parseAmount } from '../../lib/money';
import { Button } from '../../ui/Button';
import { DatePicker } from '../../ui/DatePicker';
import { Field } from '../../ui/Field';
import { Select, type SelectOption } from '../../ui/Select';
import { Sheet } from '../../ui/Sheet';
import { usePhone } from '../../ui/usePhone';
import { emptyFilter, STATUSES, TYPES, writeFilter, type FilterErrors, type HistoryFilter } from './historyFilter';
import styles from './HistoryFilters.module.css';

const typeOptions: SelectOption[] = [
  { value: '', label: 'Tümü' },
  ...TYPES.map((t) => ({ value: t, label: transactionTypeLabels[t] })),
];

const statusOptions: SelectOption[] = [
  { value: '', label: 'Tümü' },
  ...STATUSES.map((s) => ({ value: s, label: transactionStatusLabels[s] })),
];

const sortOptions: SelectOption[] = [
  { value: 'CreatedAt-Desc', label: 'En yeni' },
  { value: 'CreatedAt-Asc', label: 'En eski' },
  { value: 'Amount-Desc', label: 'Tutar: büyükten küçüğe' },
  { value: 'Amount-Asc', label: 'Tutar: küçükten büyüğe' },
];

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

type Props = {
  filter: HistoryFilter;
  errors: FilterErrors;
  // Without one (all accounts) the amount fields carry no currency suffix.
  currency?: Currency;
  onChange: (next: HistoryFilter) => void;
};

// How many controls differ from the default, for the phone's "Filtrele · 2".
export function activeFilterCount(filter: HistoryFilter): number {
  const fields = (['from', 'to', 'type', 'status', 'min', 'max'] as const).filter((k) => filter[k] !== '').length;
  const sorted = filter.sort !== emptyFilter.sort || filter.dir !== emptyFilter.dir ? 1 : 0;
  return fields + sorted;
}

/**
 * Selects and dates apply at once; amounts on blur or Enter, so typing does not fire a request per key.
 * On a phone the controls live in a sheet behind one "Filtrele" button, so the list starts on the first screen.
 */
export function HistoryFilters({ filter, errors, currency, onChange }: Props) {
  const phone = usePhone();
  const [sheetOpen, setSheetOpen] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(() => toDraft(filter));
  const [amountErrors, setAmountErrors] = useState<Partial<Record<AmountKey, string>>>({});

  // Back button or "Filtreleri temizle" changed the URL: drop the drafts.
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
    setSheetOpen(false);
  }

  const onAmountKey = (key: AmountKey) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitAmount(key);
  };

  const isDefault = writeFilter(filter).toString() === writeFilter(emptyFilter).toString();
  const suffix = currency ? currencyLabels[currency] : undefined;

  const clear = isDefault ? null : (
    // Through onChange, so the admin page keeps its customer scope.
    <button type="button" className={styles.clear} onClick={() => onChange(emptyFilter)}>
      Filtreleri temizle
    </button>
  );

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
      <Select label="Tür" value={filter.type} options={typeOptions} onChange={(v) => apply({ type: v as HistoryFilter['type'] })} />
      <Select
        label="Durum"
        value={filter.status}
        options={statusOptions}
        onChange={(v) => apply({ status: v as HistoryFilter['status'] })}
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
      <Select
        label="Sıralama"
        value={`${filter.sort}-${filter.dir}`}
        options={sortOptions}
        onChange={(v) => {
          const [sort, dir] = v.split('-') as [HistoryFilter['sort'], HistoryFilter['dir']];
          apply({ sort, dir });
        }}
      />
    </div>
  );

  if (phone) {
    const count = activeFilterCount(filter);
    return (
      <div className={`${styles.bar} ${styles.phoneBar}`}>
        <Button ref={openRef} aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
          {count > 0 ? `Filtrele · ${count}` : 'Filtrele'}
        </Button>
        {clear}
        {sheetOpen ? (
          <Sheet title="Filtrele" onClose={() => closeSheet()} returnFocus={openRef}>
            {grid}
            <div className={styles.sheetActions}>
              {clear}
              <Button variant="primary" size="lg" onClick={() => closeSheet(true)}>
                Sonuçları göster
              </Button>
            </div>
          </Sheet>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.bar}>
      {grid}
      {clear}
    </div>
  );
}

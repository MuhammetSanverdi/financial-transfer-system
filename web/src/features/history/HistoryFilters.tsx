import { useState, type KeyboardEvent } from 'react';
import { currencyLabels, transactionStatusLabels, transactionTypeLabels, type Currency } from '../../lib/labels';
import { formatAmount, parseAmount } from '../../lib/money';
import { DatePicker } from '../../ui/DatePicker';
import { Field } from '../../ui/Field';
import { Select, type SelectOption } from '../../ui/Select';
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

/**
 * Selects and dates apply at once; amounts on blur or Enter, so typing does not fire a request per key.
 */
export function HistoryFilters({ filter, errors, currency, onChange }: Props) {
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

  function commitAmount(key: AmountKey) {
    const text = draft[key].trim();
    if (text === '') return apply({ [key]: '' });
    const parsed = parseAmount(text);
    if (!parsed.ok) {
      setAmountErrors((e) => ({ ...e, [key]: parsed.message }));
      return;
    }
    apply({ [key]: String(parsed.value) });
  }

  const onAmountKey = (key: AmountKey) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitAmount(key);
  };

  const isDefault = writeFilter(filter).toString() === writeFilter(emptyFilter).toString();
  const suffix = currency ? currencyLabels[currency] : undefined;

  return (
    <div className={styles.bar}>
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
      {isDefault ? null : (
        // Through onChange, so the admin page keeps its customer scope.
        <button type="button" className={styles.clear} onClick={() => onChange(emptyFilter)}>
          Filtreleri temizle
        </button>
      )}
    </div>
  );
}

import type { components } from '../../api/schema';
import type { TransactionStatus, TransactionType } from '../../lib/labels';
import { parseAmount } from '../../lib/money';

type SortBy = components['schemas']['HistorySortBy'];
type SortDirection = components['schemas']['SortDirection'];

// The history filter as it lives in the URL query string; empty string means "not set".
export type HistoryFilter = {
  from: string;
  to: string;
  type: TransactionType | '';
  status: TransactionStatus | '';
  min: string;
  max: string;
  sort: SortBy;
  dir: SortDirection;
};

export type FilterErrors = Partial<Record<'from' | 'to' | 'min' | 'max', string>>;

export const emptyFilter: HistoryFilter = {
  from: '',
  to: '',
  type: '',
  status: '',
  min: '',
  max: '',
  sort: 'CreatedAt',
  dir: 'Desc',
};

const TYPES: readonly TransactionType[] = ['Deposit', 'Withdrawal', 'Transfer'];
const STATUSES: readonly TransactionStatus[] = ['Pending', 'Completed', 'Failed'];

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

// Unknown enum values in a hand-edited URL fall back to the default instead of reaching the API.
export function readFilter(params: URLSearchParams): HistoryFilter {
  return {
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    type: oneOf(params.get('type'), TYPES) ?? '',
    status: oneOf(params.get('status'), STATUSES) ?? '',
    min: params.get('min') ?? '',
    max: params.get('max') ?? '',
    sort: oneOf(params.get('sort'), ['CreatedAt', 'Amount'] as const) ?? 'CreatedAt',
    dir: oneOf(params.get('dir'), ['Asc', 'Desc'] as const) ?? 'Desc',
  };
}

// Defaults and empty values are left out so a clean URL means "no filter".
export function writeFilter(filter: HistoryFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of ['from', 'to', 'type', 'status', 'min', 'max'] as const) {
    if (filter[key] !== '') params.set(key, filter[key]);
  }
  if (filter.sort !== emptyFilter.sort) params.set('sort', filter.sort);
  if (filter.dir !== emptyFilter.dir) params.set('dir', filter.dir);
  return params;
}

// True when the filter narrows the result (sorting does not).
export function narrows(filter: HistoryFilter): boolean {
  return Boolean(filter.from || filter.to || filter.type || filter.status || filter.min || filter.max);
}

// Shape and a real calendar day: "2026-13-45" does not round-trip.
function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export type ApiFilter = { ok: true; query: Record<string, string> } | { ok: false; errors: FilterErrors };

// Validates the filter and maps it to the API's query names; an invalid filter is never sent.
export function toApiFilter(filter: HistoryFilter): ApiFilter {
  const errors: FilterErrors = {};
  const query: Record<string, string> = {};

  if (filter.from && !isDate(filter.from)) errors.from = 'Geçerli bir tarih girin.';
  if (filter.to && !isDate(filter.to)) errors.to = 'Geçerli bir tarih girin.';
  // yyyy-MM-dd strings compare like dates.
  if (!errors.from && !errors.to && filter.from && filter.to && filter.from > filter.to) {
    errors.to = 'Bitiş tarihi başlangıçtan önce olamaz.';
  }

  const amounts: Partial<Record<'min' | 'max', number>> = {};
  for (const key of ['min', 'max'] as const) {
    if (!filter[key]) continue;
    const parsed = parseAmount(filter[key]);
    if (parsed.ok) amounts[key] = parsed.value;
    else errors[key] = parsed.message;
  }
  if (amounts.min !== undefined && amounts.max !== undefined && amounts.min > amounts.max) {
    errors.max = 'En çok tutar, en az tutardan küçük olamaz.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  if (filter.from) query.From = filter.from;
  if (filter.to) query.To = filter.to;
  if (filter.type) query.Type = filter.type;
  if (filter.status) query.Status = filter.status;
  if (amounts.min !== undefined) query.MinAmount = String(amounts.min);
  if (amounts.max !== undefined) query.MaxAmount = String(amounts.max);
  query.SortBy = filter.sort;
  query.SortDirection = filter.dir;
  return { ok: true, query };
}

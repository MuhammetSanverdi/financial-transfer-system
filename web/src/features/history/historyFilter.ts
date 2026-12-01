import type { components } from '../../api/schema';
import { isBusinessDate } from '../../lib/dates';
import type { TransactionStatus, TransactionType } from '../../lib/labels';
import { parseAmount } from '../../lib/money';
import { oneOf } from '../../lib/oneOf';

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

export const TYPES: readonly TransactionType[] = ['Deposit', 'Withdrawal', 'Transfer'];
export const STATUSES: readonly TransactionStatus[] = ['Pending', 'Completed', 'Failed'];

export const SORT_LABELS: Record<`${SortBy}-${SortDirection}`, string> = {
  'CreatedAt-Desc': 'En yeni',
  'CreatedAt-Asc': 'En eski',
  'Amount-Desc': 'Tutar: büyükten küçüğe',
  'Amount-Asc': 'Tutar: küçükten büyüğe',
};

// Unknown enum values in a hand-edited URL fall back to the default instead of reaching the API.
export function readFilter(params: URLSearchParams): HistoryFilter {
  return {
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    type: oneOf<TransactionType | ''>(params.get('type'), TYPES, ''),
    status: oneOf<TransactionStatus | ''>(params.get('status'), STATUSES, ''),
    min: params.get('min') ?? '',
    max: params.get('max') ?? '',
    sort: oneOf(params.get('sort'), ['CreatedAt', 'Amount'] as const, 'CreatedAt'),
    dir: oneOf(params.get('dir'), ['Asc', 'Desc'] as const, 'Desc'),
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

// Only these narrow which rows of a day are listed; a date range keeps whole days.
export function narrowsRows(filter: HistoryFilter): boolean {
  return Boolean(filter.type || filter.status || filter.min || filter.max);
}

export type ApiFilter = { ok: true; query: Record<string, string> } | { ok: false; errors: FilterErrors };

// Validates the filter and maps it to the API's query names; an invalid filter is never sent.
export function toApiFilter(filter: HistoryFilter): ApiFilter {
  const errors: FilterErrors = {};
  const query: Record<string, string> = {};

  if (filter.from && !isBusinessDate(filter.from)) errors.from = 'Geçerli bir tarih girin.';
  if (filter.to && !isBusinessDate(filter.to)) errors.to = 'Geçerli bir tarih girin.';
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

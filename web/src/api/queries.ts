import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type ApiResult } from './client';
import type { components } from './schema';

type Schemas = components['schemas'];
export type Account = Schemas['AccountResponse'];
export type SummaryReport = Schemas['SummaryReportResponse'];
export type HistoryItem = Schemas['TransactionHistoryItemResponse'];
export type HistoryPage = Schemas['CursorPagedResponseOfTransactionHistoryItemResponse'];
export type CreateAccountRequest = Schemas['CreateAccountCommandRequest'];
export type TransactionDetail = Schemas['TransactionDetailResponse'];
export type AccountLookup = Schemas['AccountLookupResponse'];
export type TransferRequest = Schemas['TransferCommandRequest'];
export type TransactionResult = Schemas['TransactionResultResponse'];
export type BatchTransferRequest = Schemas['BatchTransferCommandRequest'];
export type Statement = Schemas['AccountStatementResponse'];
export type PeriodicItem = Schemas['PeriodicReportItem'];
export type ReportPeriod = Schemas['ReportPeriod'];
export type TransactionStats = Schemas['TransactionStatsResponse'];
export type CustomerListItem = Schemas['CustomerListItemResponse'];
export type BatchTransferResult = Schemas['BatchTransferResponse'];

// One place for cache keys, so mutations invalidate exactly what screens read.
export const queryKeys = {
  myAccounts: ['accounts', 'me'] as const,
  account: (id: string) => ['account', id] as const,
  history: (accountId: string, filter: object) => ['history', accountId, filter] as const,
  transaction: (number: string) => ['transaction', number] as const,
  reports: (kind: string, params: object) => ['reports', kind, params] as const,
  customers: (params: object) => ['customers', params] as const,
  customer: (id: string) => ['customer', id] as const,
  transactions: (filter: object) => ['transactions', filter] as const,
  lookup: (accountNumber: string) => ['lookup', accountNumber] as const,
};

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  return (await apiFetch<T>(path, { signal })).data;
}

export function useMyAccounts() {
  return useQuery({
    queryKey: queryKeys.myAccounts,
    queryFn: ({ signal }) => get<Account[]>('/api/accounts/me', signal),
  });
}

export type ReportRange = { from: string; to: string };
// Optional narrowing for admins; a customer is always scoped to their own data by the server.
export type ReportScope = { accountId?: string; customerId?: string };

function reportQuery(range: ReportRange, scope: ReportScope = {}, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({ ...extra, ...range });
  if (scope.accountId) params.set('accountId', scope.accountId);
  else if (scope.customerId) params.set('customerId', scope.customerId);
  return params.toString();
}

export function useSummaryReport(range: ReportRange, scope?: ReportScope) {
  return useQuery({
    queryKey: queryKeys.reports('summary', { ...range, ...scope }),
    queryFn: ({ signal }) => get<SummaryReport>(`/api/reports/summary?${reportQuery(range, scope)}`, signal),
  });
}

export function useStatement(accountId: string, range: ReportRange) {
  return useQuery({
    queryKey: queryKeys.reports('statement', { accountId, ...range }),
    queryFn: ({ signal }) =>
      get<Statement>(`/api/reports/accounts/${encodeURIComponent(accountId)}/statement?${reportQuery(range)}`, signal),
    enabled: accountId !== '',
  });
}

export function usePeriodicReport(period: ReportPeriod, range: ReportRange, scope: ReportScope) {
  return useQuery({
    queryKey: queryKeys.reports('periodic', { period, ...range, ...scope }),
    queryFn: async ({ signal }) =>
      (await get<PeriodicItem[] | null>(`/api/reports/periodic?${reportQuery(range, scope, { period })}`, signal)) ?? [],
  });
}

export function useTransactionStats(range: ReportRange, scope: ReportScope) {
  return useQuery({
    queryKey: queryKeys.reports('stats', { ...range, ...scope }),
    queryFn: ({ signal }) => get<TransactionStats>(`/api/reports/transaction-stats?${reportQuery(range, scope)}`, signal),
  });
}

// Admin scope picker: first page of customers matching the text.
export function useCustomerSearch(search: string) {
  const params = { Search: search, Page: 1, PageSize: 10 };
  return useQuery({
    queryKey: queryKeys.customers(params),
    queryFn: ({ signal }) =>
      get<{ items: CustomerListItem[] }>(`/api/customers?${new URLSearchParams({ Search: search, Page: '1', PageSize: '10' })}`, signal),
  });
}

export function useCustomerAccounts(customerId: string) {
  return useQuery({
    queryKey: [...queryKeys.customer(customerId), 'accounts'],
    queryFn: ({ signal }) => get<Account[]>(`/api/customers/${encodeURIComponent(customerId)}/accounts`, signal),
    enabled: customerId !== '',
  });
}

// Newest transactions of one account; disabled until there is an account.
export function useRecentTransactions(accountId: string | undefined, pageSize = 5) {
  return useQuery({
    queryKey: queryKeys.history(accountId ?? '', { pageSize }),
    queryFn: ({ signal }) => get<HistoryPage>(`/api/accounts/${accountId}/transactions?PageSize=${pageSize}`, signal),
    enabled: accountId !== undefined,
  });
}

export function useAccount(id: string) {
  return useQuery({
    queryKey: queryKeys.account(id),
    queryFn: ({ signal }) => get<Account>(`/api/accounts/${encodeURIComponent(id)}`, signal),
  });
}

// Filtered history, one cursor page at a time. The filter is part of the key, so a new filter starts without a cursor.
export function useAccountHistory(accountId: string, filter: Record<string, string>, enabled: boolean, pageSize = 25) {
  return useInfiniteQuery({
    queryKey: queryKeys.history(accountId, { ...filter, pageSize }),
    queryFn: ({ signal, pageParam }) => {
      const params = new URLSearchParams({ ...filter, PageSize: String(pageSize) });
      if (pageParam) params.set('Cursor', pageParam);
      return get<HistoryPage>(`/api/accounts/${encodeURIComponent(accountId)}/transactions?${params}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : null),
    enabled,
  });
}

export function useTransaction(transactionNumber: string) {
  return useQuery({
    queryKey: queryKeys.transaction(transactionNumber),
    queryFn: ({ signal }) => get<TransactionDetail>(`/api/transactions/${encodeURIComponent(transactionNumber)}`, signal),
  });
}

export function useOpenAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateAccountRequest) =>
      (await apiFetch<Account>('/api/accounts', { method: 'POST', body: JSON.stringify(body) })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.myAccounts }),
  });
}

// Transfer target preview; disabled until there is a complete number to look up.
export function useAccountLookup(accountNumber: string | null) {
  return useQuery({
    queryKey: queryKeys.lookup(accountNumber ?? ''),
    queryFn: ({ signal }) =>
      get<AccountLookup>(`/api/accounts/lookup?${new URLSearchParams({ accountNumber: accountNumber ?? '' })}`, signal),
    enabled: accountNumber !== null,
    // Rate limited per user (30/min): never retry, and reuse an answer for a while.
    retry: false,
    staleTime: 60_000,
  });
}

// Money POSTs: the caller owns the idempotency key (see useMoneyIntent), so these are plain functions, not mutations.
export function postTransfer(body: TransferRequest, idempotencyKey: string): Promise<ApiResult<TransactionResult>> {
  return apiFetch<TransactionResult>('/api/transactions/transfers', {
    method: 'POST',
    body: JSON.stringify(body),
    idempotencyKey,
  });
}

export function postBatchTransfer(body: BatchTransferRequest, idempotencyKey: string): Promise<ApiResult<BatchTransferResult>> {
  return apiFetch<BatchTransferResult>('/api/transactions/transfers/batch', {
    method: 'POST',
    body: JSON.stringify(body),
    idempotencyKey,
  });
}

// Balances, histories and reports all change after money moves (a Failed attempt is in history too).
export function useInvalidateMoney() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [queryKeys.myAccounts, ['account'], ['history'], ['reports']]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

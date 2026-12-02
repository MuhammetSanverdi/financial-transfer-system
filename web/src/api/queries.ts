import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type ApiResult } from './client';
import type { components } from './schema';
import type { AccountStatus, TransactionStatus } from '../lib/labels';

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
export type CustomerPage = Schemas['PagedResponseOfCustomerListItemResponse'];
export type Customer = Schemas['CustomerResponse'];
export type CreateCustomerRequest = Schemas['CreateCustomerCommandRequest'];
export type UpdateCustomerRequest = Schemas['UpdateCustomerCommandRequest'];
export type DepositRequest = Schemas['DepositCommandRequest'];
export type WithdrawRequest = Schemas['WithdrawCommandRequest'];
export type BatchTransferResult = Schemas['BatchTransferResponse'];
export type TransferBatch = Schemas['TransferBatchResponse'];
export type TransferBatchPage = Schemas['PagedResponseOfTransferBatchResponse'];
export type TransferBatchDetail = Schemas['TransferBatchDetailResponse'];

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
  batches: (params: object) => ['batches', params] as const,
  batch: (id: string) => ['batch', id] as const,
};

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  return (await apiFetch<T>(path, { signal })).data;
}

// Customer only: the endpoint is 403 for admins, so they pass enabled = false.
export function useMyAccounts(enabled = true) {
  return useQuery({
    queryKey: queryKeys.myAccounts,
    queryFn: ({ signal }) => get<Account[]>('/api/accounts/me', signal),
    enabled,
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
    // A new range or scope dims the old figures instead of collapsing them to a skeleton.
    placeholderData: keepPreviousData,
  });
}

export function useStatement(accountId: string, range: ReportRange) {
  return useQuery({
    queryKey: queryKeys.reports('statement', { accountId, ...range }),
    queryFn: ({ signal }) =>
      get<Statement>(`/api/reports/accounts/${encodeURIComponent(accountId)}/statement?${reportQuery(range)}`, signal),
    enabled: accountId !== '',
    placeholderData: keepPreviousData,
  });
}

export function usePeriodicReport(period: ReportPeriod, range: ReportRange, scope: ReportScope) {
  return useQuery({
    queryKey: queryKeys.reports('periodic', { period, ...range, ...scope }),
    queryFn: async ({ signal }) =>
      (await get<PeriodicItem[] | null>(`/api/reports/periodic?${reportQuery(range, scope, { period })}`, signal)) ?? [],
    placeholderData: keepPreviousData,
  });
}

export function useTransactionStats(range: ReportRange, scope: ReportScope) {
  return useQuery({
    queryKey: queryKeys.reports('stats', { ...range, ...scope }),
    queryFn: ({ signal }) => get<TransactionStats>(`/api/reports/transaction-stats?${reportQuery(range, scope)}`, signal),
    placeholderData: keepPreviousData,
  });
}

// Admin scope picker: first page of customers matching the text.
export function useCustomerSearch(search: string) {
  const params = { Search: search, Page: '1', PageSize: '10' };
  return useQuery({
    queryKey: queryKeys.customers(params),
    queryFn: ({ signal }) => get<{ items: CustomerListItem[] }>(`/api/customers?${new URLSearchParams(params)}`, signal),
  });
}

export function useCustomerAccounts(customerId: string) {
  return useQuery({
    queryKey: [...queryKeys.customer(customerId), 'accounts'],
    queryFn: ({ signal }) => get<Account[]>(`/api/customers/${encodeURIComponent(customerId)}/accounts`, signal),
    enabled: customerId !== '',
  });
}

// Admin: every transaction, optionally only those touching one customer's accounts.
export function useAllTransactions(customerId: string, filter: Record<string, string>, enabled: boolean, pageSize = 25) {
  return useInfiniteQuery({
    queryKey: queryKeys.transactions({ ...filter, customerId, pageSize }),
    queryFn: ({ signal, pageParam }) => {
      const params = new URLSearchParams({ ...filter, PageSize: String(pageSize) });
      if (customerId) params.set('customerId', customerId);
      if (pageParam) params.set('Cursor', pageParam);
      return get<HistoryPage>(`/api/transactions?${params}`, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : null),
    enabled,
    // A new filter or scope keeps the old rows (dimmed) until the new ones arrive.
    placeholderData: keepPreviousData,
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

// enabled: false only reads what another component fetched; it still passes the real queryFn,
// so it never stops that component's query from refetching (skipToken would).
export function useAccount(id: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.account(id),
    queryFn: ({ signal }) => get<Account>(`/api/accounts/${encodeURIComponent(id)}`, signal),
    enabled,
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
    // Only the same account's previous rows stand in while a new filter loads, never another account's.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === accountId ? previous : undefined),
  });
}

export function useTransaction(transactionNumber: string) {
  return useQuery({
    queryKey: queryKeys.transaction(transactionNumber),
    queryFn: ({ signal }) => get<TransactionDetail>(`/api/transactions/${encodeURIComponent(transactionNumber)}`, signal),
  });
}

// Without a customerId the signed-in customer's own account is opened; with one, an admin opens it for that customer.
export function useOpenAccount(customerId?: string) {
  const queryClient = useQueryClient();
  const path = customerId ? `/api/customers/${encodeURIComponent(customerId)}/accounts` : '/api/accounts';
  return useMutation({
    mutationFn: async (body: CreateAccountRequest) => (await apiFetch<Account>(path, { method: 'POST', body: JSON.stringify(body) })).data,
    onSuccess: () => {
      if (customerId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.customer(customerId) });
        return queryClient.invalidateQueries({ queryKey: ['customers'] });
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.myAccounts });
    },
  });
}

export const CUSTOMER_PAGE_SIZE = 20;

export function useCustomers(search: string, page: number) {
  const params = { Search: search, Page: String(page), PageSize: String(CUSTOMER_PAGE_SIZE) };
  return useQuery({
    queryKey: queryKeys.customers(params),
    queryFn: ({ signal }) => get<CustomerPage>(`/api/customers?${new URLSearchParams(params)}`, signal),
    placeholderData: keepPreviousData,
  });
}

export const BATCH_PAGE_SIZE = 20;

export function useTransferBatches(status: TransactionStatus | null, page: number) {
  const params: Record<string, string> = { Page: String(page), PageSize: String(BATCH_PAGE_SIZE) };
  if (status) params.Status = status;
  return useQuery({
    queryKey: queryKeys.batches(params),
    queryFn: ({ signal }) => get<TransferBatchPage>(`/api/transfer-batches?${new URLSearchParams(params)}`, signal),
    placeholderData: keepPreviousData,
  });
}

export function useTransferBatch(id: string) {
  return useQuery({
    queryKey: queryKeys.batch(id),
    queryFn: ({ signal }) => get<TransferBatchDetail>(`/api/transfer-batches/${encodeURIComponent(id)}`, signal),
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: queryKeys.customer(id),
    queryFn: ({ signal }) => get<Customer>(`/api/customers/${encodeURIComponent(id)}`, signal),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateCustomerRequest) =>
      (await apiFetch<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(body) })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customers'] }),
  });
}

export function useUpdateCustomer(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateCustomerRequest) =>
      (await apiFetch<Customer>(`/api/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) })).data,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.customer(id) }),
      queryClient.invalidateQueries({ queryKey: ['customers'] }),
    ]),
  });
}

export function useSetAccountStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: AccountStatus }) =>
      (await apiFetch<Account>(`/api/accounts/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })).data,
    // A 409 means someone else changed it: refetch either way so the screen shows the truth.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customer'] }),
        queryClient.invalidateQueries({ queryKey: ['account'] }),
      ]),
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

export type CashMode = 'deposit' | 'withdrawal';
export type CashRequest = DepositRequest & { mode: CashMode };

// `mode` is part of the intent (same body on another endpoint is another intent) but not of the wire body.
export function postCash({ mode, ...body }: CashRequest, idempotencyKey: string): Promise<ApiResult<TransactionResult>> {
  return apiFetch<TransactionResult>(`/api/transactions/${mode === 'deposit' ? 'deposits' : 'withdrawals'}`, {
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
  // Resolves when the active queries have refetched (failed refetches included).
  return async () => {
    const keys = [queryKeys.myAccounts, ['account'], ['history'], ['reports'], ['transactions'], ['customer']];
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
}

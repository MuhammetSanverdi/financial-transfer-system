import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './client';
import type { components } from './schema';

type Schemas = components['schemas'];
export type Account = Schemas['AccountResponse'];
export type SummaryReport = Schemas['SummaryReportResponse'];
export type HistoryItem = Schemas['TransactionHistoryItemResponse'];
export type HistoryPage = Schemas['CursorPagedResponseOfTransactionHistoryItemResponse'];
export type CreateAccountRequest = Schemas['CreateAccountCommandRequest'];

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

export function useSummaryReport(range: { from: string; to: string }) {
  return useQuery({
    queryKey: queryKeys.reports('summary', range),
    queryFn: ({ signal }) => get<SummaryReport>(`/api/reports/summary?${new URLSearchParams(range)}`, signal),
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

export function useOpenAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateAccountRequest) =>
      (await apiFetch<Account>('/api/accounts', { method: 'POST', body: JSON.stringify(body) })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.myAccounts }),
  });
}

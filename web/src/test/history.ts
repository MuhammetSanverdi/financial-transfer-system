import type { HistoryItem, HistoryPage } from '../api/queries';

export function historyItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    transactionId: 't1',
    transactionNumber: 'TX-0001',
    type: 'Transfer',
    status: 'Completed',
    direction: 'Debit',
    amount: 12.34,
    currency: 'TRY',
    balanceAfter: 87.76,
    counterpartyAccountNumber: '2000300040005555',
    description: 'Kira',
    failureReason: null,
    createdAt: '2026-11-30T19:41:00Z',
    completedAt: '2026-11-30T19:41:00Z',
    sourceAccountNumber: null,
    targetAccountNumber: null,
    ...overrides,
  };
}

export function historyPage(items: HistoryItem[], nextCursor: string | null = null): HistoryPage {
  return { items, nextCursor, hasMore: nextCursor !== null };
}

// Query of every history request the fetch mock saw.
export function historyRequests(fetchMock: { mock: { calls: unknown[][] } }): URLSearchParams[] {
  return fetchMock.mock.calls
    .map((c) => c[0] as string)
    .filter((url) => /\/transactions\?/.test(url) && !url.includes('/export'))
    .map((url) => new URL(url, 'http://x').searchParams);
}

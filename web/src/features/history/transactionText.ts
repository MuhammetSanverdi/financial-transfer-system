import type { HistoryItem } from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { transactionTypeLabels, transferDirectionLabels } from '../../lib/labels';

// What happened, from this account's side: "Giden transfer", "Para yatırma", ...
export function transactionTitle(t: HistoryItem): string {
  if (t.type === 'Transfer' && t.direction) return transferDirectionLabels[t.direction];
  return transactionTypeLabels[t.type];
}

// "•••• 5555 · Kira": masked counterparty and description, whichever exist.
export function transactionDetail(t: HistoryItem): string {
  return [t.counterpartyAccountNumber ? maskAccountNumber(t.counterpartyAccountNumber) : null, t.description]
    .filter(Boolean)
    .join(' · ');
}

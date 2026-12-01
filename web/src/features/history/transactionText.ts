import type { HistoryItem } from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { transactionTypeLabels, transferDirectionLabels } from '../../lib/labels';

// What happened, from this account's side: "Giden transfer", "Para yatırma", ...
export function transactionTitle(t: HistoryItem): string {
  if (t.type === 'Transfer' && t.direction) return transferDirectionLabels[t.direction];
  return transactionTypeLabels[t.type];
}

// Account history has a counterparty; the admin list has both sides instead ("•••• 1234 → •••• 5678", one side for cash).
export function parties(t: HistoryItem): string | null {
  if (t.counterpartyAccountNumber) return maskAccountNumber(t.counterpartyAccountNumber);
  if (!t.sourceAccountNumber && !t.targetAccountNumber) return null;
  const source = t.sourceAccountNumber ? maskAccountNumber(t.sourceAccountNumber) : null;
  const target = t.targetAccountNumber ? maskAccountNumber(t.targetAccountNumber) : null;
  return [source, '→', target].filter(Boolean).join(' ');
}

// "•••• 5555 · Kira": masked parties and description, whichever exist.
export function transactionDetail(t: HistoryItem): string {
  return [parties(t), t.description].filter(Boolean).join(' · ');
}

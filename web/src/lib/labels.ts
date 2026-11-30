// The API sends enums as strings, but the generated schema types them as numbers,
// so the string unions live here next to their Turkish labels.
export type Currency = 'TRY' | 'USD' | 'EUR';
export type EntryDirection = 'Debit' | 'Credit';
export type TransactionType = 'Deposit' | 'Withdrawal' | 'Transfer';
export type TransactionStatus = 'Pending' | 'Completed' | 'Failed';
export type TransactionFailureReason = 'InsufficientFunds' | 'AccountPassive' | 'CurrencyMismatch';

export const transactionTypeLabels: Record<TransactionType, string> = {
  Deposit: 'Para yatırma',
  Withdrawal: 'Para çekme',
  Transfer: 'Transfer',
};

export const transactionStatusLabels: Record<TransactionStatus, string> = {
  Pending: 'Beklemede',
  Completed: 'Tamamlandı',
  Failed: 'Gerçekleşmedi',
};

export const failureReasonLabels: Record<TransactionFailureReason, string> = {
  InsufficientFunds: 'yetersiz bakiye',
  AccountPassive: 'hesap pasif',
  CurrencyMismatch: 'para birimi uyuşmuyor',
};

export const currencyLabels: Record<Currency, string> = {
  TRY: '₺',
  USD: 'USD',
  EUR: 'EUR',
};

import type { components } from '../api/schema';

type Schemas = components['schemas'];
export type Currency = Schemas['Currency'];
export type EntryDirection = Schemas['EntryDirection'];
export type TransactionType = Schemas['TransactionType'];
export type TransactionStatus = Schemas['TransactionStatus'];
export type TransactionFailureReason = Schemas['TransactionFailureReason'];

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

import type { components } from '../api/schema';

type Schemas = components['schemas'];
export type Currency = Schemas['Currency'];
export type AccountStatus = Schemas['AccountStatus'];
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

// Title of a transfer row seen from the account's side.
export const transferDirectionLabels: Record<EntryDirection, string> = {
  Debit: 'Giden transfer',
  Credit: 'Gelen transfer',
};

export const failureReasonLabels: Record<TransactionFailureReason, string> = {
  InsufficientFunds: 'yetersiz bakiye',
  AccountPassive: 'hesap pasif',
  CurrencyMismatch: 'para birimi uyuşmuyor',
};

// A Failed transaction without a reason the client knows.
export const unknownFailureReasonLabel = 'işlem reddedildi';

export const currencyLabels: Record<Currency, string> = {
  TRY: '₺',
  USD: 'USD',
  EUR: 'EUR',
};

// Currency as a word in a sentence: "TL hesabı", "USD bakiye".
export const currencyNames: Record<Currency, string> = {
  TRY: 'TL',
  USD: 'USD',
  EUR: 'EUR',
};

export const accountStatusLabels: Record<AccountStatus, string> = {
  Active: 'Aktif',
  Passive: 'Pasif',
};

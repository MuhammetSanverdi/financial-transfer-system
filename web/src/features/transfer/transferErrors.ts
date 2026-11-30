import type { ApiError } from '../../api/errors';
import { maskAccountNumber } from '../../lib/accountNumber';
import { failureReasonLabels, unknownFailureReasonLabel, type TransactionFailureReason } from '../../lib/labels';
import { formatAmount } from '../../lib/money';

// What the confirm dialog can do about an error; everything else goes back to the form.
export type DialogErrorKind = 'retry' | 'conflict';

export function dialogErrorKind(error: ApiError): DialogErrorKind | null {
  if (error.status === 0 || error.status === 429 || error.status >= 500) return 'retry';
  if (error.status === 409) return 'conflict';
  return null;
}

export function dialogErrorMessage(error: ApiError): string {
  if (error.status === 429) return 'Çok sık işlem yaptınız, biraz bekleyin.';
  if (error.status === 409) return 'Bu istek daha önce farklı bilgilerle gönderilmiş. Yeniden gönderirseniz yeni bir işlem olarak gönderilir.';
  if (error.status >= 500) return 'Sunucuda bir sorun oluştu. Tekrar denemeniz güvenli; aynı transfer ikinci kez yapılmaz.';
  return 'Bağlantı koptu. Tekrar denemeniz güvenli; aynı transfer ikinci kez yapılmaz.';
}

// Which input a server error key belongs to: "amount", "items[2].amount" → amount, and so on.
export type ErrorField = 'source' | 'target' | 'amount' | 'description' | 'items';

export function errorField(key: string): ErrorField | null {
  const name = key.replace(/^items\[\d+\]\./, '').toLowerCase();
  if (name === 'amount') return 'amount';
  if (name === 'targetaccountnumber') return 'target';
  if (name === 'description') return 'description';
  if (name === 'sourceaccountid') return 'source';
  if (name === 'items') return 'items';
  return null;
}

const fallback: Record<ErrorField, string> = {
  source: 'Gönderen hesabı kontrol edin.',
  target: 'Hesap numarasını kontrol edin.',
  amount: 'Tutarı kontrol edin.',
  description: 'Açıklamayı kontrol edin.',
  items: 'Alıcı listesini kontrol edin.',
};

// The API sends English messages without codes: match the field first, then the known
// ValidationMessages constants of that field; anything new gets the field's Turkish fallback.
export function validationMessage(field: ErrorField, message: string): string {
  switch (field) {
    case 'amount': {
      const max = /^Amount must not exceed (\d+(?:\.\d+)?)\.$/.exec(message);
      if (max) return `Tutar en fazla ${formatAmount(Number(max[1]))} olabilir.`;
      if (message === 'Amount must have at most 2 decimal places.') return 'En fazla 2 ondalık basamak.';
      if (message === 'Amount must be greater than zero.') return 'Tutar sıfırdan büyük olmalı.';
      break;
    }
    case 'target':
      if (message === 'Account number must be 16 digits with a valid check digit.') return 'Geçerli bir hesap numarası girin.';
      if (message === 'Source and target accounts must be different.') return 'Gönderen ve alıcı hesap aynı olamaz.';
      break;
    case 'description': {
      const max = /^Description must be at most (\d+) characters\.$/.exec(message);
      if (max) return `Açıklama en fazla ${max[1]} karakter olabilir.`;
      break;
    }
    case 'items': {
      if (message === 'Each target account may appear only once in a batch.') return 'Her alıcı hesap listede bir kez yer alabilir.';
      const size = /^Items must contain between 1 and (\d+) entries\.$/.exec(message);
      if (size) return `Listede 1–${size[1]} alıcı olmalı.`;
      break;
    }
  }
  return fallback[field];
}

// { "amount": [...], "items[2].amount": [...] } → first Turkish message per key; unknown keys are left out.
export function fieldErrors(error: ApiError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, messages] of Object.entries(error.errors ?? {})) {
    const field = errorField(key);
    if (field && messages[0]) out[key] = validationMessage(field, messages[0]);
  }
  return out;
}

export function isRecipientNotFound(error: ApiError): boolean {
  return error.status === 404 && /recipient/i.test(error.title);
}

export function formErrorMessage(error: ApiError): string {
  if (error.status === 404) return isRecipientNotFound(error) ? 'Alıcı hesap bulunamadı.' : 'Gönderen hesap bulunamadı.';
  if (error.status === 400) return 'Formdaki işaretli alanları düzeltin.';
  return 'Transfer gönderilemedi.';
}

// Batch failureReason: "1234567890123456: InsufficientFunds" or "InsufficientFunds".
export function batchFailureText(failureReason: string | null): string {
  if (!failureReason) return 'Hiçbir transfer yapılmadı.';
  const [first, second] = failureReason.split(': ');
  const accountNumber = second === undefined ? null : first;
  const reason = (second ?? first) as TransactionFailureReason;
  const label = failureReasonLabels[reason] ?? unknownFailureReasonLabel;
  return accountNumber ? `${maskAccountNumber(accountNumber)} · ${label}` : label;
}

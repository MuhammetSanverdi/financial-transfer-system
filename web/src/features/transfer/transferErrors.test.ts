import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/errors';
import { batchFailureText, errorField, fieldErrors, validationMessage } from './transferErrors';

// One case per backend ValidationMessages constant the money screens can receive, so a wording change fails here.
describe('validationMessage', () => {
  it.each([
    ['amount', 'Amount must not exceed 1000000.', 'Tutar en fazla 1.000.000,00 olabilir.'],
    ['amount', 'Amount must have at most 2 decimal places.', 'En fazla 2 ondalık basamak.'],
    ['amount', 'Amount must be greater than zero.', 'Tutar sıfırdan büyük olmalı.'],
    ['target', 'Account number must be 16 digits with a valid check digit.', 'Geçerli bir hesap numarası girin.'],
    ['target', 'Source and target accounts must be different.', 'Gönderen ve alıcı hesap aynı olamaz.'],
    ['description', 'Description must be at most 250 characters.', 'Açıklama en fazla 250 karakter olabilir.'],
    ['items', 'Each target account may appear only once in a batch.', 'Her alıcı hesap listede bir kez yer alabilir.'],
    ['items', 'Items must contain between 1 and 100 entries.', 'Listede 1–100 alıcı olmalı.'],
  ] as const)('validationMessage_%s_%s', (field, message, expected) => {
    expect(validationMessage(field, message)).toBe(expected);
  });

  it('validationMessage_UnknownMessage_FallsBackPerField', () => {
    expect(validationMessage('amount', 'Something new.')).toBe('Tutarı kontrol edin.');
    expect(validationMessage('target', 'Amount must not exceed 5.')).toBe('Hesap numarasını kontrol edin.');
  });

  it('fieldErrors_MapsKnownKeysAndDropsUnknown', () => {
    const error = new ApiError(400, {
      errors: { 'items[1].amount': ['Amount must not exceed 1000000.'], 'Idempotency-Key': ['x'] },
    });
    expect(fieldErrors(error)).toEqual({ 'items[1].amount': 'Tutar en fazla 1.000.000,00 olabilir.' });
    expect(errorField('items[3].targetAccountNumber')).toBe('target');
  });

  it('batchFailureText_MasksNumberAndTranslatesReason', () => {
    expect(batchFailureText('1277724360654247: InsufficientFunds')).toBe('•••• 4247 · yetersiz bakiye');
    expect(batchFailureText('CurrencyMismatch')).toBe('para birimi uyuşmuyor');
  });
});

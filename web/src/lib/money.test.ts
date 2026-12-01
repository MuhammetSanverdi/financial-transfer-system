import { describe, expect, it } from 'vitest';
import { formatMoney, formatSigned, fromCents, parseAmount, toCents } from './money';

describe('parseAmount', () => {
  it.each([
    ['1.250,50', 1250.5],
    ['1250,5', 1250.5],
    ['1250.50', 1250.5],
    ['0,01', 0.01],
    ['1.250', 1250],
    ['12.5', 12.5],
    ['1,250.50', 1250.5],
    ['1.234.567,89', 1234567.89],
    ['  42 ', 42],
  ])('parseAmount_%s_Returns%s', (input, expected) => {
    expect(parseAmount(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ['12,345', 'En fazla 2 ondalık basamak.'],
    ['1250.555', 'En fazla 2 ondalık basamak.'],
    ['-5', 'Geçerli bir tutar girin.'],
    ['+5', 'Geçerli bir tutar girin.'],
    ['0', 'Tutar sıfırdan büyük olmalı.'],
    ['0,00', 'Tutar sıfırdan büyük olmalı.'],
    ['', 'Geçerli bir tutar girin.'],
    ['abc', 'Geçerli bir tutar girin.'],
    ['1,2,3', 'Geçerli bir tutar girin.'],
    ['1.2.3', 'Geçerli bir tutar girin.'],
    ['12a', 'Geçerli bir tutar girin.'],
  ])('parseAmount_%s_Rejected', (input, message) => {
    expect(parseAmount(input)).toEqual({ ok: false, message });
  });
});

describe('formatting', () => {
  it('formatMoney_Try_UsesLiraSign', () => {
    expect(formatMoney(1250.5, 'TRY')).toBe('1.250,50 ₺');
  });

  it('formatMoney_Negative_UsesRealMinus', () => {
    expect(formatMoney(-1250.5, 'TRY')).toBe('−1.250,50 ₺');
  });

  it('formatMoney_Usd_UsesCode', () => {
    expect(formatMoney(300, 'USD')).toBe('300,00 USD');
  });

  it('formatSigned_Debit_UsesUnicodeMinus', () => {
    expect(formatSigned(12.34, 'TRY', 'Debit')).toBe('−12,34 ₺');
  });

  it('formatSigned_Credit_UsesPlus', () => {
    expect(formatSigned(750, 'TRY', 'Credit')).toBe('+750,00 ₺');
  });
});

describe('cents', () => {
  it('toCents_AvoidsFloatDrift', () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30);
  });

  it('fromCents_RoundTrips', () => {
    expect(fromCents(toCents(1250.5))).toBe(1250.5);
  });
});

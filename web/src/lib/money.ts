import { currencyLabels, type Currency, type EntryDirection } from './labels';

const numberFormat = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type ParseAmountResult = { ok: true; value: number } | { ok: false; message: string };

const invalid: ParseAmountResult = { ok: false, message: 'Geçerli bir tutar girin.' };

// "1.250,50": the number alone, e.g. to prefill an amount field.
export function formatAmount(amount: number): string {
  return numberFormat.format(amount);
}

// Negative amounts get a real minus (U+2212), like formatSigned; Intl gives an ASCII hyphen.
export function formatMoney(amount: number, currency: Currency): string {
  return `${formatAmount(amount).replace(/^-/, '−')} ${currencyLabels[currency]}`;
}

export function formatSigned(amount: number, currency: Currency, direction: EntryDirection): string {
  const sign = direction === 'Credit' ? '+' : '−';
  return `${sign}${formatMoney(Math.abs(amount), currency)}`;
}

export function toCents(n: number): number {
  return Math.round(n * 100);
}

export function fromCents(c: number): number {
  return c / 100;
}

// Accepts tr-TR ("1.250,50") and en ("1,250.50") input; see the decimal-separator rules below.
export function parseAmount(input: string): ParseAmountResult {
  const text = input.trim();
  if (!/^[\d.,]+$/.test(text)) return invalid;

  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let integerPart: string;
  let fractionPart = '';

  if (lastDot >= 0 && lastComma >= 0) {
    // The later separator is the decimal one, the other groups thousands.
    const decimalIndex = Math.max(lastDot, lastComma);
    const thousands = decimalIndex === lastDot ? ',' : '.';
    integerPart = text.slice(0, decimalIndex);
    fractionPart = text.slice(decimalIndex + 1);
    if (!isGrouped(integerPart, thousands)) return invalid;
    integerPart = integerPart.split(thousands).join('');
  } else if (lastComma >= 0) {
    [integerPart, fractionPart] = splitOnce(text, ',');
  } else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(text)) {
    integerPart = text.split('.').join('');
  } else if (lastDot >= 0) {
    [integerPart, fractionPart] = splitOnce(text, '.');
  } else {
    integerPart = text;
  }

  if (!/^\d+$/.test(integerPart) || !/^\d*$/.test(fractionPart)) return invalid;
  if (fractionPart.length > 2) return { ok: false, message: 'En fazla 2 ondalık basamak.' };

  const cents = Number(integerPart) * 100 + Number(fractionPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return invalid;
  if (cents === 0) return { ok: false, message: 'Tutar sıfırdan büyük olmalı.' };
  return { ok: true, value: fromCents(cents) };
}

function isGrouped(integerPart: string, separator: string): boolean {
  if (!integerPart.includes(separator)) return true;
  const pattern = separator === '.' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/;
  return pattern.test(integerPart);
}

function splitOnce(text: string, separator: string): [string, string] {
  const parts = text.split(separator);
  // Two separators of the same kind ("1,2,3") make the fraction non-numeric.
  return parts.length === 2 ? [parts[0], parts[1]] : ['', 'x'];
}

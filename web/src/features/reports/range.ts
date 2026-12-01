import { daysBetween, isBusinessDate, lastDays, toBusinessDate } from '../../lib/dates';

export type Preset = '30' | 'ay' | 'gecen' | '90' | 'ozel';
export const PRESETS: readonly Preset[] = ['30', 'ay', 'gecen', '90', 'ozel'];
// Same window as the overview's "Son 30 gün" figures.
export const DEFAULT_PRESET: Preset = '30';
export const MAX_RANGE_DAYS = 366;

export type RangeErrors = Partial<Record<'from' | 'to', string>>;

// Calendar arithmetic on Istanbul dates; UTC avoids DST shifts.
export function presetRange(preset: Exclude<Preset, 'ozel'>, now: Date): { from: string; to: string } {
  const [y, m] = toBusinessDate(now).split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (preset === '30') return lastDays(now, 30);
  if (preset === 'ay') return { from: `${y}-${pad(m)}-01`, to: toBusinessDate(now) };
  if (preset === 'gecen') {
    const first = new Date(Date.UTC(y, m - 2, 1));
    const last = new Date(Date.UTC(y, m - 1, 0));
    return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
  }
  return lastDays(now, 90);
}

// The backend counts both end days: to - from + 1 <= 366.
export function inclusiveDays(from: string, to: string): number {
  return daysBetween(from, to) + 1;
}

// Weekly suits a quarter, monthly a long custom range, daily the rest.
export function defaultPeriod(preset: Preset, from: string, to: string): 'Daily' | 'Weekly' | 'Monthly' {
  if (preset === '90') return 'Weekly';
  if (preset === 'ozel' && inclusiveDays(from, to) > 120) return 'Monthly';
  return 'Daily';
}

// A range that fails here is never sent; the server's 400 stays as a fallback.
export function validateRange(from: string, to: string): RangeErrors {
  const errors: RangeErrors = {};
  if (!from) errors.from = 'Başlangıç tarihini seçin.';
  else if (!isBusinessDate(from)) errors.from = 'Geçerli bir tarih girin.';
  if (!to) errors.to = 'Bitiş tarihini seçin.';
  else if (!isBusinessDate(to)) errors.to = 'Geçerli bir tarih girin.';
  if (errors.from || errors.to) return errors;
  if (from > to) errors.to = 'Bitiş tarihi başlangıçtan önce olamaz.';
  else if (inclusiveDays(from, to) > MAX_RANGE_DAYS) errors.to = `Aralık en fazla ${MAX_RANGE_DAYS} gün olabilir.`;
  return errors;
}

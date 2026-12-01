const timeZone = 'Europe/Istanbul';

const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const monthFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, month: 'long', year: 'numeric' });
const isoDayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

const dayMonthFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, day: 'numeric', month: 'long' });
const dayMonthYearFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, day: 'numeric', month: 'long', year: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, weekday: 'long' });

// "18:53" in Istanbul time.
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

// "1 Aralık 2026 Salı · 18:53 TSİ", the receipt's date line.
export function formatLongDateTime(iso: string): string {
  const date = new Date(iso);
  return `${dayMonthYearFormat.format(date)} ${weekdayFormat.format(date)} · ${timeFormat.format(date)} TSİ`;
}

export type DayLabel = { lead: string; rest: string };

// Heading of a day in a list: "Bugün · 1 Aralık Salı", "Dün · …", else "25 Kasım · Salı" (year added when not this year).
export function dayLabel(day: string, now: Date): DayLabel {
  // Noon UTC is the same calendar day in Istanbul.
  const date = new Date(`${day}T12:00:00Z`);
  const today = toBusinessDate(now);
  const yesterday = lastDays(now, 2).from;
  const dayMonth = dayMonthFormat.format(date);
  const weekday = weekdayFormat.format(date);
  if (day === today) return { lead: 'Bugün', rest: `${dayMonth} ${weekday}` };
  if (day === yesterday) return { lead: 'Dün', rest: `${dayMonth} ${weekday}` };
  const lead = day.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYearFormat.format(date);
  return { lead, rest: weekday };
}

export function formatDay(iso: string): string {
  return dayFormat.format(new Date(iso));
}

// Times are always Istanbul time; `zone` appends "TSİ" where a screen states it once.
export function formatDateTime(iso: string, { zone = false }: { zone?: boolean } = {}): string {
  const date = new Date(iso);
  const text = `${dayFormat.format(date)} ${timeFormat.format(date)}`;
  return zone ? `${text} TSİ` : text;
}

// yyyy-MM-dd of the Istanbul calendar day, as the API expects for business dates.
export function toBusinessDate(d: Date): string {
  const parts = Object.fromEntries(isoDayFormat.formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// "Aralık 2026" for the Istanbul month of the date.
export function formatMonthYear(d: Date): string {
  return monthFormat.format(d);
}

// The last `days` Istanbul days including today, as business dates.
export function lastDays(d: Date, days: number): { from: string; to: string } {
  const to = toBusinessDate(d);
  const [y, m, day] = to.split('-').map(Number);
  // Plain calendar arithmetic on the Istanbul date; UTC avoids DST shifts.
  const from = new Date(Date.UTC(y, m - 1, day - (days - 1))).toISOString().slice(0, 10);
  return { from, to };
}

// Shape and a real calendar day: "2026-13-45" does not round-trip.
export function isBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Whole days from one business date to a later one.
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

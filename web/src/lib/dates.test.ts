import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDay, formatMonthYear, lastDays, toBusinessDate } from './dates';

describe('dates', () => {
  it('formatDateTime_Utc_ShowsIstanbulTime', () => {
    expect(formatDateTime('2026-11-29T21:30:00Z')).toBe('30.11.2026 00:30');
    expect(formatDateTime('2026-11-29T21:30:00Z', { zone: true })).toBe('30.11.2026 00:30 TSİ');
  });

  it('formatDay_Utc_ShowsIstanbulDay', () => {
    expect(formatDay('2026-11-29T21:30:00Z')).toBe('30.11.2026');
  });

  it('toBusinessDate_LateUtcEvening_IsNextIstanbulDay', () => {
    expect(toBusinessDate(new Date('2026-11-29T21:30:00Z'))).toBe('2026-11-30');
  });

  it('lastDays_LateUtcEvening_EndsOnIstanbulDayAndCrossesMonth', () => {
    expect(lastDays(new Date('2026-11-30T21:30:00Z'), 30)).toEqual({ from: '2026-11-02', to: '2026-12-01' });
    expect(lastDays(new Date('2026-03-01T10:00:00Z'), 30)).toEqual({ from: '2026-01-31', to: '2026-03-01' });
    expect(formatMonthYear(new Date('2026-11-30T21:30:00Z'))).toBe('Aralık 2026');
  });
});

import { describe, expect, it } from 'vitest';
import { dayLabel, formatDateTime, formatDay, formatLongDateTime, formatMonthYear, formatTime, lastDays, toBusinessDate } from './dates';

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

  it('formatLongDateTime_Utc_ShowsIstanbulDayAndTime', () => {
    expect(formatLongDateTime('2026-12-01T15:53:00Z')).toBe('1 Aralık 2026 Salı · 18:53 TSİ');
    expect(formatTime('2026-11-30T21:05:00Z')).toBe('00:05');
  });

  it('dayLabel_TodayYesterdayOlderAndOtherYear', () => {
    // 22:30Z on 30 Nov is already 1 Dec in Istanbul.
    const now = new Date('2026-11-30T22:30:00Z');
    expect(dayLabel('2026-12-01', now)).toEqual({ lead: 'Bugün', rest: '1 Aralık Salı' });
    expect(dayLabel('2026-11-30', now)).toEqual({ lead: 'Dün', rest: '30 Kasım Pazartesi' });
    expect(dayLabel('2026-11-25', now)).toEqual({ lead: '25 Kasım', rest: 'Çarşamba' });
    expect(dayLabel('2025-11-25', now)).toEqual({ lead: '25 Kasım 2025', rest: 'Salı' });
  });
});

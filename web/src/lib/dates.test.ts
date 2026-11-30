import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDay, toBusinessDate } from './dates';

describe('dates', () => {
  it('formatDateTime_Utc_ShowsIstanbulTime', () => {
    expect(formatDateTime('2026-11-29T21:30:00Z')).toBe('30.11.2026 00:30');
  });

  it('formatDay_Utc_ShowsIstanbulDay', () => {
    expect(formatDay('2026-11-29T21:30:00Z')).toBe('30.11.2026');
  });

  it('toBusinessDate_LateUtcEvening_IsNextIstanbulDay', () => {
    expect(toBusinessDate(new Date('2026-11-29T21:30:00Z'))).toBe('2026-11-30');
  });
});

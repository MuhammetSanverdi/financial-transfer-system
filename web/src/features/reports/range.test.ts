import { describe, expect, it } from 'vitest';
import { barScale } from './PeriodicTab';
import { defaultPeriod, presetRange, validateRange } from './range';

describe('range', () => {
  it('validateRange_366InclusiveDays_Accepted', () => {
    expect(validateRange('2025-12-01', '2026-12-01')).toEqual({});
  });

  it('validateRange_367InclusiveDays_Rejected', () => {
    expect(validateRange('2025-11-30', '2026-12-01').to).toBe('Aralık en fazla 366 gün olabilir.');
  });

  it('presetRange_Month_StartsOnFirstAndEndsToday', () => {
    expect(presetRange('ay', new Date('2026-12-15T10:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-15' });
  });

  it('presetRange_LastMonthInJanuary_IsPreviousDecember', () => {
    expect(presetRange('gecen', new Date('2026-01-10T10:00:00Z'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('presetRange_LastMonthInMarchOfLeapYear_EndsOnFeb29', () => {
    expect(presetRange('gecen', new Date('2028-03-05T10:00:00Z'))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('presetRange_Last30Days_MatchesOverview', () => {
    expect(presetRange('30', new Date('2026-12-01T10:00:00Z'))).toEqual({ from: '2026-11-02', to: '2026-12-01' });
  });

  it('presetRange_Last90Days_IsInclusive', () => {
    expect(presetRange('90', new Date('2026-12-01T10:00:00Z'))).toEqual({ from: '2026-09-03', to: '2026-12-01' });
  });

  it('presetRange_NearIstanbulMidnight_UsesIstanbulDay', () => {
    // 22:30 UTC is already the next day in Istanbul.
    expect(presetRange('ay', new Date('2026-11-30T22:30:00Z')).to).toBe('2026-12-01');
  });

  it('defaultPeriod_FollowsRangeLength', () => {
    expect(defaultPeriod('ay', '', '')).toBe('Daily');
    expect(defaultPeriod('30', '', '')).toBe('Daily');
    expect(defaultPeriod('90', '', '')).toBe('Weekly');
    expect(defaultPeriod('ozel', '2026-01-01', '2026-05-01')).toBe('Monthly');
    expect(defaultPeriod('ozel', '2026-01-01', '2026-04-30')).toBe('Daily');
  });
});

describe('barScale', () => {
  it('barScale_OneOutlier_IgnoresIt', () => {
    expect(barScale([100, 200, 300, 400, 500, 600, 700, 800, 900, 2_000_000])).toBe(900);
  });

  it('barScale_AllZero_FallsBackToOne', () => {
    expect(barScale([0, 0])).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { historyItem } from '../../test/history';
import { endOfDayBalance, groupByDay } from './dayGroups';

describe('dayGroups', () => {
  it('groupByDay_IstanbulMidnight_SplitsByLocalDay', () => {
    // 20:59Z is 23:59 in Istanbul; 21:00Z is already the next day there.
    const late = historyItem({ transactionId: 'a', createdAt: '2026-11-30T21:00:00Z' });
    const before = historyItem({ transactionId: 'b', createdAt: '2026-11-30T20:59:00Z' });
    const groups = groupByDay([late, before]);
    expect(groups.map((g) => g.day)).toEqual(['2026-12-01', '2026-11-30']);
    expect(groups[0].items).toEqual([late]);
  });

  it('groupByDay_NextPageSameDay_MergesIntoOneGroup', () => {
    const page1 = [
      historyItem({ transactionId: 'a', createdAt: '2026-11-30T15:00:00Z' }),
      historyItem({ transactionId: 'b', createdAt: '2026-11-30T09:00:00Z' }),
    ];
    const page2 = [
      historyItem({ transactionId: 'c', createdAt: '2026-11-30T06:00:00Z' }),
      historyItem({ transactionId: 'd', createdAt: '2026-11-28T06:00:00Z' }),
    ];
    const groups = groupByDay([...page1, ...page2]);
    expect(groups.map((g) => [g.day, g.items.map((i) => i.transactionId)])).toEqual([
      ['2026-11-30', ['a', 'b', 'c']],
      ['2026-11-28', ['d']],
    ]);
  });

  it('endOfDayBalance_LatestCompleted_SkipsFailedAndOrder', () => {
    const items = [
      historyItem({ transactionId: 'f', status: 'Failed', balanceAfter: null, createdAt: '2026-11-30T18:00:00Z' }),
      historyItem({ transactionId: 'a', balanceAfter: 100, createdAt: '2026-11-30T09:00:00Z' }),
      historyItem({ transactionId: 'b', balanceAfter: 80, createdAt: '2026-11-30T12:00:00Z' }),
    ];
    // Not the first row: the latest completed one, whatever the list order.
    expect(endOfDayBalance(items)).toBe(80);
    expect(endOfDayBalance([items[0]])).toBeNull();
  });
});

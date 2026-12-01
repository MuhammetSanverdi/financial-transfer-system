import { describe, expect, it } from 'vitest';
import { filterChips } from './ActiveFilterChips';
import { emptyFilter } from './historyFilter';

describe('filterChips', () => {
  it('filterChips_EachActiveFilter_OneChipWithItsPatch', () => {
    const filter = { ...emptyFilter, from: '2026-11-01', type: 'Deposit' as const, status: 'Failed' as const, max: '1250.5', dir: 'Asc' as const };
    const chips = filterChips(filter, { currency: 'TRY' });
    expect(chips.map((c) => c.label)).toEqual(['Başlangıç: 01.11.2026', 'Durum: Gerçekleşmedi', 'En çok 1.250,50 ₺', 'Sıralama: En eski']);
    expect(chips.find((c) => c.key === 'sort')?.patch).toEqual({ sort: 'CreatedAt', dir: 'Desc' });
    expect(filterChips(filter, { includeType: true }).map((c) => c.key)).toContain('type');
    expect(filterChips(emptyFilter)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { sortAccounts } from './accounts';
import type { AccountStatus, Currency } from './labels';

const acc = (id: string, currency: Currency, balance: number, status: AccountStatus = 'Active') => ({ id, currency, balance, status });

describe('sortAccounts', () => {
  it('sortAccounts_ActiveFirst_ThenCurrencyOrder_ThenBalanceDescending', () => {
    const sorted = sortAccounts([
      acc('eur', 'EUR', 900),
      acc('oldTry', 'TRY', 5000, 'Passive'),
      acc('usd', 'USD', 10),
      acc('trySmall', 'TRY', 1),
      acc('tryBig', 'TRY', 100),
      acc('oldUsd', 'USD', 0, 'Passive'),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(['tryBig', 'trySmall', 'usd', 'eur', 'oldTry', 'oldUsd']);
  });

  it('sortAccounts_EqualKeys_KeepOrder_AndDoNotMutate', () => {
    const input = [acc('b', 'TRY', 0), acc('a', 'TRY', 0)];
    expect(sortAccounts(input).map((a) => a.id)).toEqual(['b', 'a']);
    expect(sortAccounts(input)).not.toBe(input);
  });
});

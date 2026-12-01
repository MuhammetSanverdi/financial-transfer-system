import type { AccountStatus, Currency } from './labels';

export const CURRENCY_ORDER: Currency[] = ['TRY', 'USD', 'EUR'];

type Sortable = { status: AccountStatus; currency: Currency; balance: number };

// Active before passive, then TL, USD, EUR, then the larger balance; ties keep the API's order.
export function sortAccounts<T extends Sortable>(accounts: readonly T[]): T[] {
  return [...accounts].sort(
    (a, b) =>
      Number(a.status !== 'Active') - Number(b.status !== 'Active') ||
      CURRENCY_ORDER.indexOf(a.currency) - CURRENCY_ORDER.indexOf(b.currency) ||
      b.balance - a.balance,
  );
}

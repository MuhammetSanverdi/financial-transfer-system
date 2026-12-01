import { Link } from 'react-router';
import type { HistoryItem } from '../../api/queries';
import { Money } from '../../ui/Money';
import { useReturnState } from './returnTo';
import { transactionTitle } from './transactionText';

// Row pieces shared by the overview's recent list and the history table; each page owns the layout.

export function TransactionLink({ item, className }: { item: HistoryItem; className?: string }) {
  const state = useReturnState();
  return (
    <Link to={`/islemler/${item.transactionNumber}`} state={state} className={className}>
      {transactionTitle(item)}
    </Link>
  );
}

// A failed transaction moved no money: no sign, muted.
export function TransactionAmount({ item, className }: { item: HistoryItem; className?: string }) {
  const failed = item.status === 'Failed';
  return (
    <Money
      amount={item.amount}
      currency={item.currency}
      direction={failed ? undefined : (item.direction ?? undefined)}
      muted={failed}
      className={className}
    />
  );
}

import type { HistoryItem } from '../../api/queries';
import { formatDateTime } from '../../lib/dates';
import { Money } from '../../ui/Money';
import { StatusText } from '../../ui/StatusText';
import type { HistoryFilter } from './historyFilter';
import { TransactionAmount, TransactionLink } from './TransactionParts';
import { transactionDetail } from './transactionText';
import stack from '../../ui/StackedRows.module.css';
import styles from './HistoryTable.module.css';

type Props = {
  items: HistoryItem[];
  sort: Pick<HistoryFilter, 'sort' | 'dir'>;
  // All-accounts list for admins: no running balance, first column stays while scrolling sideways.
  admin?: boolean;
};

// Normal states stay quiet: only a pending or failed transaction says so, under its description.
function ExceptionStatus({ item }: { item: HistoryItem }) {
  if (item.status === 'Completed') return null;
  return (
    <div className={styles.sub}>
      <StatusText status={item.status} failureReason={item.failureReason} />
    </div>
  );
}

/** Account history; each row links to the transaction. Under 640 px the rows stack. */
export function HistoryTable({ items, sort, admin = false }: Props) {
  const ariaSort = (column: HistoryFilter['sort']) =>
    sort.sort === column ? (sort.dir === 'Asc' ? 'ascending' : 'descending') : undefined;

  return (
    <table className={`${styles.table} ${stack.stacked} ${admin ? styles.admin : ''}`}>
      <thead>
        <tr>
          <th scope="col" aria-sort={ariaSort('CreatedAt')}>
            Tarih (TSİ)
          </th>
          <th scope="col">İşlem</th>
          <th scope="col" className={styles.right} aria-sort={ariaSort('Amount')}>
            Tutar
          </th>
          {admin ? null : (
            <th scope="col" className={styles.right}>
              İşlem sonrası bakiye
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {items.map((t) => {
          const detail = transactionDetail(t);
          return (
            <tr key={t.transactionId} className={`${styles.row} ${stack.row}`}>
              <td className={`${styles.date} ${stack.sub} num`}>{formatDateTime(t.createdAt)}</td>
              <td className={`${styles.what} ${stack.lead}`}>
                {/* Stretched over the whole row by CSS, so the row is one link without onClick on <tr>. */}
                <TransactionLink item={t} className={styles.title} />
                {detail ? <div className={`${styles.sub} num`}>{detail}</div> : null}
                <ExceptionStatus item={t} />
              </td>
              <td className={`${styles.right} ${styles.amount} ${stack.end}`}>
                <TransactionAmount item={t} />
              </td>
              {admin ? null : (
                <td className={`${styles.right} ${styles.balance} ${stack.subEnd}`}>
                  {t.balanceAfter === null ? (
                    <span className={styles.sub}>—</span>
                  ) : (
                    <Money amount={t.balanceAfter} currency={t.currency} muted />
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The overview's short list: İşlem, Tarih (TSİ), Tutar; the status replaces the detail line. Same phone rows as above. */
export function RecentTable({ items }: { items: HistoryItem[] }) {
  return (
    <table className={`${styles.table} ${stack.stacked}`}>
      <thead>
        <tr>
          <th scope="col">İşlem</th>
          <th scope="col">Tarih (TSİ)</th>
          <th scope="col" className={styles.right}>
            Tutar
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((t) => (
          <tr key={t.transactionId} className={`${styles.row} ${stack.row}`}>
            <td className={`${styles.what} ${stack.lead}`}>
              <TransactionLink item={t} className={styles.title} />
              <div className={`${styles.sub} num`}>
                {t.status !== 'Completed' ? (
                  <StatusText status={t.status} failureReason={t.failureReason} />
                ) : (
                  transactionDetail(t)
                )}
              </div>
            </td>
            <td className={`${styles.date} ${stack.sub} num`}>{formatDateTime(t.createdAt)}</td>
            <td className={`${styles.right} ${styles.amount} ${stack.end}`}>
              <TransactionAmount item={t} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

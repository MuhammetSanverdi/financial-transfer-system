import { Fragment, useState } from 'react';
import type { HistoryItem } from '../../api/queries';
import { dayLabel, formatDateTime, formatTime } from '../../lib/dates';
import { StatusText } from '../../ui/StatusText';
import { TxIcon } from '../history/DayGroupedList';
import { groupByDay } from '../history/dayGroups';
import { TransactionAmount, TransactionLink } from '../history/TransactionParts';
import { parties } from '../history/transactionText';
import styles from './AdminTransactions.module.css';

type Props = {
  items: HistoryItem[];
  // Date order gets day rows and a time column; amount order a flat list with full dates.
  grouped: boolean;
  sortedBy: 'CreatedAt' | 'Amount';
  dir: 'Asc' | 'Desc';
};

/** Dense list of every transaction; columns drop out as the screen narrows (see the CSS). */
export function AdminTable({ items, grouped, sortedBy, dir }: Props) {
  const [now] = useState(() => new Date());
  const ariaSort = (column: Props['sortedBy']) => (sortedBy === column ? (dir === 'Asc' ? 'ascending' : 'descending') : undefined);
  const groups = grouped ? groupByDay(items) : [{ day: '', items }];

  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col" aria-sort={ariaSort('CreatedAt')}>
            {grouped ? 'Saat' : 'Tarih (TSİ)'}
          </th>
          <th scope="col">İşlem</th>
          <th scope="col" className={styles.desc}>
            Açıklama
          </th>
          <th scope="col">Durum</th>
          <th scope="col" className={styles.right} aria-sort={ariaSort('Amount')}>
            Tutar
          </th>
          <th scope="col" className={styles.id}>
            İşlem no
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => {
          const label = g.day ? dayLabel(g.day, now) : null;
          return (
            <Fragment key={g.day}>
              {label ? (
                <tr className={styles.group}>
                  <th scope="colgroup" colSpan={6}>
                    <b>{label.lead}</b> · {label.rest}
                  </th>
                </tr>
              ) : null}
              {g.items.map((t) => (
                <tr key={t.transactionId} className={styles.row} data-failed={t.status === 'Failed' || undefined}>
                  <td className={`${styles.time} num`}>{grouped ? formatTime(t.createdAt) : formatDateTime(t.createdAt)}</td>
                  <td>
                    <div className={styles.what}>
                      <TxIcon item={t} />
                      <div className={styles.whatText}>
                        {/* Stretched over the row by CSS, so the row is one link without onClick on <tr>. */}
                        <TransactionLink item={t} className={styles.title} />
                        <span className={`${styles.flow} num`}>{parties(t)}</span>
                      </div>
                    </div>
                  </td>
                  <td className={styles.desc}>{t.description ?? <span className={styles.muted}>—</span>}</td>
                  <td>
                    <StatusText status={t.status} failureReason={t.failureReason} />
                  </td>
                  <td className={styles.right}>
                    <TransactionAmount item={t} className={styles.amount} />
                  </td>
                  <td className={`${styles.id} num`}>{t.transactionNumber}</td>
                </tr>
              ))}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

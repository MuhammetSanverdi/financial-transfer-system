import { Fragment, useState } from 'react';
import type { HistoryItem } from '../../api/queries';
import { dayLabel, formatDateTime, formatTime } from '../../lib/dates';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { StatusText } from '../../ui/StatusText';
import { openRowLink } from '../../ui/rowLink';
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

type SortOf = (column: Props['sortedBy']) => 'ascending' | 'descending' | undefined;

function Head({ grouped, ariaSort }: { grouped: boolean; ariaSort: SortOf }) {
  return (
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
  );
}

/** The table's head and a day of grey rows, the shape of the loaded table. */
export function AdminTableSkeleton({ grouped, rows = 8 }: { grouped: boolean; rows?: number }) {
  return (
    <SkeletonRegion>
      <table className={styles.table}>
        <Head grouped={grouped} ariaSort={() => undefined} />
        <tbody>
          {grouped ? (
            <tr className={styles.group}>
              <th scope="colgroup" colSpan={6}>
                <Bone width={120} height={12} inline />
              </th>
            </tr>
          ) : null}
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i} className={styles.row}>
              <td className={styles.time}>
                <Bone width={40} height={12} inline />
              </td>
              <td>
                <div className={styles.what}>
                  <Bone width={32} height={32} radius="50%" />
                  <div className={`${styles.whatText} ${styles.boneLines}`}>
                    <Bone width={110} height={13} />
                    <Bone width={150} height={11} />
                  </div>
                </div>
              </td>
              <td className={styles.desc}>
                <Bone width={100} height={12} inline />
              </td>
              <td>
                <Bone width={70} height={12} inline />
              </td>
              <td className={styles.right}>
                <Bone width={84} height={13} inline />
              </td>
              <td className={styles.id}>
                <Bone width={110} height={12} inline />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </SkeletonRegion>
  );
}

/** Dense list of every transaction; columns drop out as the screen narrows (see the CSS). */
export function AdminTable({ items, grouped, sortedBy, dir }: Props) {
  const [now] = useState(() => new Date());
  const ariaSort = (column: Props['sortedBy']) => (sortedBy === column ? (dir === 'Asc' ? 'ascending' : 'descending') : undefined);
  const groups = grouped ? groupByDay(items) : [{ day: '', items }];

  return (
    <table className={styles.table}>
      <Head grouped={grouped} ariaSort={ariaSort} />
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
                <tr key={t.transactionId} className={styles.row} data-failed={t.status === 'Failed' || undefined} onClick={openRowLink}>
                  <td className={`${styles.time} num`}>{grouped ? formatTime(t.createdAt) : formatDateTime(t.createdAt)}</td>
                  <td>
                    <div className={styles.what}>
                      <TxIcon item={t} />
                      <div className={styles.whatText}>
                        {/* The whole row opens the transaction (openRowLink); keyboard users use this link. */}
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

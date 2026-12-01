import { useId, useState, type ReactNode } from 'react';
import type { HistoryItem } from '../../api/queries';
import { dayLabel, formatTime } from '../../lib/dates';
import { formatAmount } from '../../lib/money';
import { IconClose, IconDeposit, IconReceive, IconSend, IconSwap, IconWithdraw } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { StatusText } from '../../ui/StatusText';
import { endOfDayBalance, groupByDay } from './dayGroups';
import { TransactionAmount, TransactionLink } from './TransactionParts';
import { transactionDetail } from './transactionText';
import styles from './DayGroupedList.module.css';

// account: one account's history (time in the sub line, balance under the amount);
// overview: several accounts (account name in the sub line, time under the amount); admin: both parties, no balance.
export type RowVariant = 'account' | 'overview' | 'admin';

type Props = {
  items: HistoryItem[];
  variant: RowVariant;
  // False when the list is not in date order (sorted by amount): one flat list.
  grouped?: boolean;
  // "Gün sonu" per day; only when each loaded day holds all of its completed entries.
  endOfDay?: boolean;
  // Overview: the account a row belongs to.
  accountName?: (item: HistoryItem) => string | undefined;
  rowKey?: (item: HistoryItem) => string;
};

export function TxIcon({ item }: { item: HistoryItem }) {
  let icon: ReactNode;
  let tone: 'in' | 'fail' | undefined;
  if (item.status === 'Failed') {
    icon = <IconClose size={18} />;
    tone = 'fail';
  } else if (item.type === 'Deposit') {
    icon = <IconDeposit />;
    tone = item.direction === 'Credit' ? 'in' : undefined;
  } else if (item.type === 'Withdrawal') icon = <IconWithdraw />;
  else if (item.direction === 'Credit') {
    icon = <IconReceive />;
    tone = 'in';
  } else if (item.direction === 'Debit') icon = <IconSend />;
  else icon = <IconSwap />;
  return (
    <span className={styles.icon} data-tone={tone} aria-hidden="true">
      {icon}
    </span>
  );
}

function TxRow({ item, variant, accountName }: { item: HistoryItem; variant: RowVariant; accountName?: string }) {
  const failed = item.status === 'Failed';
  const time = formatTime(item.createdAt);
  const sub = [transactionDetail(item), variant === 'account' ? time : accountName].filter(Boolean).join(' · ');

  let endLine: ReactNode = time;
  if (variant === 'account') {
    if (item.balanceAfter !== null) endLine = `Bakiye ${formatAmount(item.balanceAfter)}`;
    else endLine = failed ? 'Bakiye değişmedi' : null;
  }

  return (
    <li className={styles.row} data-tx-row="" data-failed={failed || undefined}>
      <TxIcon item={item} />
      <div className={styles.text}>
        {/* Stretched over the row by CSS: the whole row opens the transaction. */}
        <TransactionLink item={item} className={styles.title} />
        {sub ? <div className={`${styles.sub} num`}>{sub}</div> : null}
        {item.status !== 'Completed' ? (
          <div className={styles.status}>
            <StatusText status={item.status} failureReason={item.failureReason} />
          </div>
        ) : null}
      </div>
      <div className={styles.end}>
        <TransactionAmount item={item} className={styles.amount} />
        {endLine ? <span className={`${styles.endLine} num`}>{endLine}</span> : null}
      </div>
    </li>
  );
}

/** Transactions grouped under "Bugün", "Dün", "25 Kasım · Salı" (Istanbul days); rows link to the receipt. */
export function DayGroupedList({ items, variant, grouped = true, endOfDay = false, accountName, rowKey }: Props) {
  // Fixed for the list's lifetime, so "Bugün" does not move while it is on screen.
  const [now] = useState(() => new Date());
  const baseId = useId();
  const keyOf = rowKey ?? ((t: HistoryItem) => t.transactionId);
  const rows = (list: HistoryItem[]) => (
    <ul className={styles.rows}>
      {list.map((t) => (
        <TxRow key={keyOf(t)} item={t} variant={variant} accountName={accountName?.(t)} />
      ))}
    </ul>
  );

  if (!grouped) return <div className={styles.list}>{rows(items)}</div>;

  return (
    <div className={styles.list}>
      {groupByDay(items).map((g) => {
        const label = dayLabel(g.day, now);
        const id = `${baseId}-${g.day}`;
        const balance = endOfDay ? endOfDayBalance(g.items) : null;
        return (
          <section key={g.day} aria-labelledby={id} className={styles.day}>
            <div className={styles.dayHead}>
              <h3 id={id} className={styles.dayTitle}>
                <b>{label.lead}</b> · {label.rest}
              </h3>
              {balance !== null ? (
                <span className={styles.eod}>
                  Gün sonu <Money amount={balance} currency={g.items[0].currency} inline />
                </span>
              ) : null}
            </div>
            {rows(g.items)}
          </section>
        );
      })}
    </div>
  );
}

/** The list's own day header and rows in grey, so the loaded list lands in the same boxes. */
type SkeletonProps = { rows?: number; days?: number; grouped?: boolean; announce?: boolean };

export function DayGroupedListSkeleton({ rows = 6, days = 1, grouped = true, announce = true }: SkeletonProps) {
  // Rows spread over the days, earlier days taking the remainder.
  const groups = grouped ? Array.from({ length: days }, (_, d) => Math.ceil((rows - d) / days)) : [rows];
  return (
    <SkeletonRegion className={styles.list} label={announce ? undefined : null}>
      {groups.map((count, d) => (
        <div key={d} className={styles.day}>
          {grouped ? (
            <div className={styles.dayHead}>
              <Bone width={120} height={13} className={styles.boneLine} />
            </div>
          ) : null}
          <ul className={styles.rows}>
            {Array.from({ length: count }, (_, i) => (
              <li key={i} className={styles.row}>
                <Bone width={40} height={40} radius="50%" />
                <div className={styles.text}>
                  <Bone width="min(180px, 70%)" height={14} className={styles.boneLine} />
                  <Bone width="min(120px, 50%)" height={12} className={styles.boneLine} />
                </div>
                <div className={styles.end}>
                  <Bone width={84} height={14} className={styles.boneLine} />
                  <Bone width={64} height={11} className={styles.boneLine} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </SkeletonRegion>
  );
}

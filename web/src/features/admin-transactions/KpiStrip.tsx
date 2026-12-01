import type { ReactNode } from 'react';
import { useTransactionStats, type ReportRange, type TransactionStats } from '../../api/queries';
import type { Currency } from '../../lib/labels';
import { fromCents, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { Money } from '../../ui/Money';
import { SkeletonLine } from '../../ui/Skeleton';
import styles from './AdminTransactions.module.css';

const CURRENCY_ORDER: Currency[] = ['TRY', 'USD', 'EUR'];
const percent = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 1 });
const count = new Intl.NumberFormat('tr-TR');

// Completed amount per currency over all types; currencies are never added together.
export function volumes(stats: TransactionStats): { currency: Currency; amount: number }[] {
  return CURRENCY_ORDER.flatMap((currency) => {
    const cents = stats.byType.filter((r) => r.currency === currency).reduce((sum, r) => sum + toCents(r.completedAmount), 0);
    return cents === 0 ? [] : [{ currency, amount: fromCents(cents) }];
  });
}

type Props = { range: ReportRange; customerId: string; rangeLabel: string };

/** Counts and volumes for the period from the transaction-stats report. */
export function KpiStrip({ range, customerId, rangeLabel }: Props) {
  const stats = useTransactionStats(range, customerId ? { customerId } : {});

  if (stats.isError)
    return (
      <div className={`${styles.kpis} ${styles.kpiError}`}>
        <span>Göstergeler yüklenemedi.</span>
        <Button onClick={() => stats.refetch()}>Tekrar dene</Button>
      </div>
    );

  const s = stats.data;
  const total = s ? s.totalCompleted + s.totalFailed : 0;
  const figure = (value: ReactNode) => (s ? value : <SkeletonLine width={90} />);

  return (
    <section className={styles.kpis} aria-label={`Göstergeler · ${rangeLabel}`}>
      <div className={styles.kpi}>
        <div className={styles.kpiLabel}>İşlem sayısı</div>
        <div className={`${styles.kpiValue} num`}>{figure(count.format(total))}</div>
        <div className={styles.kpiSub}>{rangeLabel}</div>
      </div>
      <div className={styles.kpi}>
        <div className={styles.kpiLabel}>Gerçekleşmeyen</div>
        <div className={`${styles.kpiValue} num`}>{figure(count.format(s?.totalFailed ?? 0))}</div>
        <div className={`${styles.kpiSub} num`}>{s && total > 0 ? `${percent.format(s.totalFailed / total)} oranında` : '—'}</div>
      </div>
      <div className={`${styles.kpi} ${styles.kpiVolume}`}>
        <div className={styles.kpiLabel}>Hacim · tamamlanan</div>
        {s ? (
          <VolumeList items={volumes(s)} />
        ) : (
          <div className={styles.kpiValue}>
            <SkeletonLine width={110} />
          </div>
        )}
      </div>
    </section>
  );
}

// First currency as the headline figure, the others as small lines below it.
function VolumeList({ items }: { items: { currency: Currency; amount: number }[] }) {
  if (items.length === 0) return <div className={`${styles.kpiValue} num`}>—</div>;
  const [first, ...rest] = items;
  return (
    <>
      <Money amount={first.amount} currency={first.currency} inline className={styles.kpiValue} />
      {rest.map((v) => (
        <Money key={v.currency} amount={v.amount} currency={v.currency} inline className={styles.kpiMinor} />
      ))}
    </>
  );
}

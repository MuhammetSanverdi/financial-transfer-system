import { useSummaryReport, useTransactionStats, type ReportRange, type ReportScope } from '../../api/queries';
import { currencyNames, transactionTypeLabels } from '../../lib/labels';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Refreshing, SkeletonRegion } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { StatsSkeleton, TableSkeleton } from './ReportSkeletons';

const VOLUME_COLUMNS = [
  { label: 'Para birimi' },
  { label: 'Giren', right: true },
  { label: 'Çıkan', right: true },
  { label: 'İç transfer hacmi', right: true },
];
import styles from './Reports.module.css';

const percent = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 2 });

type Props = { range: ReportRange; scope: ReportScope; systemWide: boolean };

export function StatsTab({ range, scope, systemWide }: Props) {
  const stats = useTransactionStats(range, scope);

  if (stats.isPending)
    return (
      <>
        <StatsSkeleton />
        {systemWide ? <InternalVolume range={range} /> : null}
      </>
    );
  if (stats.isError) return <Panel><LoadError error={stats.error} onRetry={() => stats.refetch()} title="İstatistikler yüklenemedi." /></Panel>;

  const s = stats.data;
  const total = s.totalCompleted + s.totalFailed;
  if (total === 0 && s.byType.length === 0)
    return (
      <>
        <Panel><EmptyState title="Bu aralıkta işlem yok." description="Başka bir tarih aralığı deneyin." /></Panel>
        {systemWide ? <InternalVolume range={range} /> : null}
      </>
    );

  return (
    <>
      <Refreshing active={stats.isPlaceholderData} resultKey={JSON.stringify([range, scope])} className={styles.panel}>
        <section className={styles.stats} aria-label="İşlem özeti">
          <div className={styles.stat}>
            <div className={styles.statLabel}>Başarı oranı</div>
            <div className={`${styles.statValue} num`}>{total === 0 ? '—' : percent.format(s.successRate)}</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.statLabel}>Tamamlanan işlem</div>
            <div className={`${styles.statValue} num`}>{s.totalCompleted}</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.statLabel}>Gerçekleşmeyen işlem</div>
            <div className={`${styles.statValue} num`}>{s.totalFailed}</div>
          </div>
        </section>
        <Panel title="Tür ve para birimine göre" padded={false}>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>İşlem istatistikleri</caption>
              <thead>
                <tr>
                  <th scope="col">Tür</th>
                  <th scope="col">Para birimi</th>
                  <th scope="col" className={styles.right}>Tamamlanan</th>
                  <th scope="col" className={styles.right}>Tamamlanan tutar</th>
                  <th scope="col" className={styles.right}>Gerçekleşmeyen</th>
                  <th scope="col" className={styles.right}>Gerçekleşmeyen tutar</th>
                </tr>
              </thead>
              <tbody>
                {s.byType.map((r) => (
                  <tr key={`${r.type}-${r.currency}`}>
                    <td>{transactionTypeLabels[r.type]}</td>
                    <td>{currencyNames[r.currency]}</td>
                    <td className={`${styles.right} num`}>{r.completedCount}</td>
                    <td className={styles.right}><Money amount={r.completedAmount} currency={r.currency} /></td>
                    <td className={`${styles.right} num`}>{r.failedCount}</td>
                    <td className={styles.right}><Money amount={r.failedAmount} currency={r.currency} muted /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </Refreshing>
      {systemWide ? <InternalVolume range={range} /> : null}
    </>
  );
}

// System-wide only: money that moved between customers does not show in anyone's totals.
function InternalVolume({ range }: { range: ReportRange }) {
  const summary = useSummaryReport(range);
  if (summary.isPending)
    return (
      <Panel title="Sistem geneli" padded={false}>
        <SkeletonRegion>
          <TableSkeleton columns={VOLUME_COLUMNS} rows={3} />
        </SkeletonRegion>
      </Panel>
    );
  if (summary.isError) return <Panel title="Sistem geneli"><LoadError error={summary.error} onRetry={() => summary.refetch()} title="Özet yüklenemedi." /></Panel>;
  const rows = summary.data.currencies;
  return (
    <Panel title="Sistem geneli" padded={false}>
      <Refreshing active={summary.isPlaceholderData} resultKey={JSON.stringify(range)}>
        {rows.length === 0 ? (
          <EmptyState title="Bu aralıkta hareket yok." />
        ) : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Sistem geneli özet</caption>
              <thead>
                <tr>
                  <th scope="col">Para birimi</th>
                  <th scope="col" className={styles.right}>Giren</th>
                  <th scope="col" className={styles.right}>Çıkan</th>
                  <th scope="col" className={styles.right}>İç transfer hacmi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.currency}>
                    <td>{currencyNames[c.currency]}</td>
                    <td className={styles.right}><Money amount={c.totalIn} currency={c.currency} /></td>
                    <td className={styles.right}><Money amount={c.totalOut} currency={c.currency} /></td>
                    <td className={styles.right}><Money amount={c.internalTransferVolume} currency={c.currency} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Refreshing>
    </Panel>
  );
}

import { useState } from 'react';
import { usePeriodicReport, type PeriodicItem, type ReportPeriod, type ReportRange, type ReportScope } from '../../api/queries';
import { formatDay, formatMonthYear } from '../../lib/dates';
import { currencyNames, type Currency } from '../../lib/labels';
import { fromCents, toCents } from '../../lib/money';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Refreshing } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { PeriodicSkeleton } from './ReportSkeletons';
import { Segmented } from '../../ui/Segmented';
import styles from './Reports.module.css';

export const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: 'Daily', label: 'Günlük' },
  { value: 'Weekly', label: 'Haftalık' },
  { value: 'Monthly', label: 'Aylık' },
];

const ORDER: Currency[] = ['TRY', 'USD', 'EUR'];

function periodLabel(period: ReportPeriod, start: string): string {
  const date = new Date(`${start}T12:00:00Z`);
  if (period === 'Monthly') return formatMonthYear(date);
  return period === 'Weekly' ? `${formatDay(date.toISOString())} haftası` : formatDay(date.toISOString());
}

type Props = { range: ReportRange; scope: ReportScope; period: ReportPeriod; onPeriod: (p: ReportPeriod) => void };

export function PeriodicTab({ range, scope, period, onPeriod }: Props) {
  const report = usePeriodicReport(period, range, scope);

  let body;
  if (report.isPending) body = <PeriodicSkeleton />;
  else if (report.isError) body = <Panel><LoadError error={report.error} onRetry={() => report.refetch()} title="Rapor yüklenemedi." /></Panel>;
  else if (report.data.length === 0) body = <Panel><EmptyState title="Bu aralıkta hareket yok." description="Başka bir tarih aralığı deneyin." /></Panel>;
  else {
    const groups = ORDER.map((currency) => ({ currency, items: report.data.filter((i) => i.currency === currency) })).filter(
      (g) => g.items.length > 0,
    );
    body = (
      <Refreshing active={report.isPlaceholderData} resultKey={JSON.stringify([period, range, scope])} className={styles.panel}>
        {groups.map((g) => (
          <CurrencyReport key={g.currency} period={period} currency={g.currency} items={g.items} />
        ))}
      </Refreshing>
    );
  }

  return (
    <>
      <Segmented label="Dönem" value={period} options={PERIODS} onChange={onPeriod} />
      {body}
    </>
  );
}

// Bars are scaled to the 90th-percentile net so one outlier cannot flatten the rest; larger ones are clipped and marked.
export function barScale(absCents: number[]): number {
  const sorted = [...absCents].sort((x, y) => x - y);
  const p90 = sorted[Math.max(0, Math.ceil(sorted.length * 0.9) - 1)] ?? 0;
  return p90 > 0 ? p90 : Math.max(...sorted, 1);
}

type Row = PeriodicItem & { netCents: number };

function CurrencyReport({ period, currency, items }: { period: ReportPeriod; currency: Currency; items: PeriodicItem[] }) {
  const rows: Row[] = items.map((i) => ({ ...i, netCents: toCents(i.totalIn) - toCents(i.totalOut) }));
  const scale = barScale(rows.map((r) => Math.abs(r.netCents)));
  const [hover, setHover] = useState<number | null>(null);

  return (
    <Panel title={`${currencyNames[currency]} dönemsel akış`} padded={false}>
      {/* Columns are capped, so one period is one slim bar on the left, not a full-width block. */}
      <div className={styles.bars} style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 40px))` }} aria-hidden="true">
        {rows.map((r, i) => {
          const abs = Math.abs(r.netCents);
          const clipped = abs > scale;
          const height = `${Math.min(abs / scale, 1) * 100}%`;
          return (
            <div key={r.periodStart} className={styles.barCell} data-active={hover === i || undefined} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <div className={styles.barHalf} data-side="up">
                {r.netCents > 0 ? (
                  <span className={styles.bar} data-sign="pos" style={{ height }}>
                    {clipped ? <span className={styles.clip}>▲</span> : null}
                  </span>
                ) : null}
              </div>
              <div className={styles.barHalf} data-side="down">
                {r.netCents < 0 ? (
                  <span className={styles.bar} data-sign="neg" style={{ height }}>
                    {clipped ? <span className={styles.clip}>▼</span> : null}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <p className={styles.legend} aria-hidden="true">
        <span className={styles.legendItem}>
          <span className={styles.swatch} data-sign="pos" /> Net giriş
        </span>
        <span className={styles.legendItem}>
          <span className={styles.swatch} data-sign="neg" /> Net çıkış
        </span>
      </p>
      {rows.some((r) => Math.abs(r.netCents) > scale) ? (
        <p className={styles.note}>▲ ▼ ölçek dışı: bu dönemlerin net akışı çubuğa sığmayacak kadar büyük.</p>
      ) : null}
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption className={styles.srOnly}>{currencyNames[currency]} dönemsel rapor</caption>
          <thead>
            <tr>
              <th scope="col">Dönem</th>
              <th scope="col" className={styles.right}>Giren</th>
              <th scope="col" className={styles.right}>Çıkan</th>
              <th scope="col" className={styles.right}>Net</th>
              <th scope="col" className={styles.right}>Tamamlanan</th>
              <th scope="col" className={styles.right}>Gerçekleşmeyen</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.periodStart} data-active={hover === i || undefined}>
                <td className="num">{periodLabel(period, r.periodStart)}</td>
                <td className={styles.right}><Money amount={r.totalIn} currency={currency} direction={r.totalIn === 0 ? undefined : 'Credit'} /></td>
                <td className={styles.right}><Money amount={r.totalOut} currency={currency} direction={r.totalOut === 0 ? undefined : 'Debit'} muted={r.totalOut === 0} /></td>
                <td className={styles.right}><Money amount={fromCents(r.netCents)} currency={currency} /></td>
                <td className={`${styles.right} num`}>{r.completedCount}</td>
                <td className={`${styles.right} num`}>{r.failedCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

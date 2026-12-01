import { Panel } from '../../ui/Panel';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import styles from './Reports.module.css';

// Loading shapes of the report tabs: real labels and table heads, grey figures and rows.

type Column = { label: string; right?: boolean };

function StatTiles({ labels, label }: { labels: string[]; label: string }) {
  return (
    <section className={styles.stats} aria-label={label}>
      {labels.map((l) => (
        <div key={l} className={styles.stat}>
          <div className={styles.statLabel}>{l}</div>
          <div className={styles.statValue}>
            <Bone width={120} height="0.8em" inline />
          </div>
        </div>
      ))}
    </section>
  );
}

export function TableSkeleton({ columns, rows }: { columns: Column[]; rows: number }) {
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col" className={c.right ? styles.right : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.label} className={c.right ? styles.right : undefined}>
                  <Bone width={c.right ? 72 : 96} height={12} inline />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const STATEMENT_COLUMNS: Column[] = [
  { label: 'Tarih (TSİ)' },
  { label: 'İşlem' },
  { label: 'Tutar', right: true },
  { label: 'İşlem sonrası bakiye', right: true },
];

export function StatementSkeleton() {
  return (
    <SkeletonRegion className={styles.panel}>
      <StatTiles label="Ekstre özeti" labels={['Açılış bakiyesi', 'Toplam giren', 'Toplam çıkan', 'Kapanış bakiyesi']} />
      <Panel title="Hareketler" padded={false}>
        <TableSkeleton columns={STATEMENT_COLUMNS} rows={6} />
      </Panel>
    </SkeletonRegion>
  );
}

export const PERIODIC_COLUMNS: Column[] = [
  { label: 'Dönem' },
  { label: 'Giren', right: true },
  { label: 'Çıkan', right: true },
  { label: 'Net', right: true },
  { label: 'Tamamlanan', right: true },
  { label: 'Gerçekleşmeyen', right: true },
];

// One currency's panel: title, the empty chart frame, legend and table.
export function PeriodicSkeleton() {
  return (
    <SkeletonRegion className={styles.panel}>
      <Panel title={<Bone width={150} height={13} inline />} padded={false}>
        <div className={styles.bars} aria-hidden="true" />
        <p className={styles.legend} aria-hidden="true">
          <span className={styles.legendItem}>
            <span className={styles.swatch} data-sign="pos" /> Net giriş
          </span>
          <span className={styles.legendItem}>
            <span className={styles.swatch} data-sign="neg" /> Net çıkış
          </span>
        </p>
        <TableSkeleton columns={PERIODIC_COLUMNS} rows={6} />
      </Panel>
    </SkeletonRegion>
  );
}

export const STATS_COLUMNS: Column[] = [
  { label: 'Tür' },
  { label: 'Para birimi' },
  { label: 'Tamamlanan', right: true },
  { label: 'Tamamlanan tutar', right: true },
  { label: 'Gerçekleşmeyen', right: true },
  { label: 'Gerçekleşmeyen tutar', right: true },
];

export function StatsSkeleton() {
  return (
    <SkeletonRegion className={styles.panel}>
      <StatTiles label="İşlem özeti" labels={['Başarı oranı', 'Tamamlanan işlem', 'Gerçekleşmeyen işlem']} />
      <Panel title="Tür ve para birimine göre" padded={false}>
        <TableSkeleton columns={STATS_COLUMNS} rows={4} />
      </Panel>
    </SkeletonRegion>
  );
}

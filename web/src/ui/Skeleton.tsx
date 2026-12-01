import styles from './Skeleton.module.css';

type Props = {
  // Placeholder rows, e.g. table rows of the list that is loading.
  rows?: number;
  // Figure tiles above the rows, e.g. balances.
  tiles?: number;
  label?: string;
};

/** Grey placeholder of the content that is loading; static under reduced motion. */
export function Skeleton({ rows = 5, tiles = 0, label = 'Yükleniyor' }: Props) {
  return (
    <div role="status" aria-label={label} className={styles.skeleton}>
      {tiles > 0 ? (
        <div className={styles.tiles}>
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className={styles.tile}>
              <span className={`${styles.bone} ${styles.short}`} />
              <span className={`${styles.bone} ${styles.figure}`} />
            </div>
          ))}
        </div>
      ) : null}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.row}>
          <div className={styles.lead}>
            <span className={`${styles.bone} ${styles.title}`} />
            <span className={`${styles.bone} ${styles.short}`} />
          </div>
          <span className={`${styles.bone} ${styles.amount}`} />
        </div>
      ))}
    </div>
  );
}

/** One line-high placeholder inside a figure or a sentence. */
export function SkeletonLine({ width = 120, label = 'Yükleniyor' }: { width?: number; label?: string }) {
  return <span role="status" aria-label={label} className={`${styles.bone} ${styles.line}`} style={{ width }} />;
}

import { useState, type CSSProperties, type ReactNode } from 'react';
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

/** A grey block of a given size, for skeletons that mirror a page's own layout. */
// `inline` sits on a text line (e.g. inside a subtitle), so the line keeps its own height.
type BoneProps = { width?: number | string; height?: number | string; radius?: number | string; inline?: boolean; className?: string };

export function Bone({ width, height = 12, radius, inline = false, className }: BoneProps) {
  const style: CSSProperties = { width, height, borderRadius: radius };
  const cls = [styles.bone, inline ? styles.inline : '', className].filter(Boolean).join(' ');
  return <span aria-hidden="true" className={cls} style={style} />;
}

/** Announces one loading region; the bones inside are decorative. A null label is a quiet part of a larger region. */
export function SkeletonRegion({ label = 'Yükleniyor', className, children }: { label?: string | null; className?: string; children: ReactNode }) {
  if (label === null)
    return (
      <div aria-hidden="true" className={className}>
        {children}
      </div>
    );
  return (
    <div role="status" aria-label={label} aria-busy="true" className={className}>
      {children}
    </div>
  );
}

type RefreshingProps = {
  // True while the content is the previous result standing in (placeholder data).
  active: boolean;
  // Identifies the result (e.g. the filter). A new one replaces the old content as a whole instead of moving its rows around.
  resultKey?: string;
  className?: string;
  children: ReactNode;
};

/** Keeps the previous content in place, dimmed, while the next one loads (no collapse to a skeleton). */
export function Refreshing({ active, resultKey, className, children }: RefreshingProps) {
  // The key of the result on screen: it stays while the old result stands in, and changes once the new one is here.
  const [shown, setShown] = useState(resultKey);
  if (!active && shown !== resultKey) setShown(resultKey);
  return (
    <div
      key={active ? shown : resultKey}
      className={[styles.refreshing, className].filter(Boolean).join(' ')}
      data-active={active || undefined}
      aria-busy={active || undefined}
    >
      {children}
    </div>
  );
}

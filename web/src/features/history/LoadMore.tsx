import { Button } from '../../ui/Button';
import styles from './LoadMore.module.css';

type Props = { count: number; hasMore: boolean; loading: boolean; failed: boolean; onMore: () => void };

/** Footer under a cursor-paged history: how many rows are shown and "Daha fazla göster". */
export function LoadMore({ count, hasMore, loading, failed, onMore }: Props) {
  return (
    <div className={styles.foot}>
      <span className={`${styles.count} num`} aria-live="polite">
        {count} gösteriliyor
      </span>
      {failed ? (
        <span className={styles.moreError} role="alert">
          Daha fazla yüklenemedi.
        </span>
      ) : null}
      {hasMore ? (
        <Button busy={loading} onClick={onMore}>
          {failed ? 'Tekrar dene' : 'Daha fazla göster'}
        </Button>
      ) : null}
    </div>
  );
}

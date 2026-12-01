import type { ReactNode } from 'react';
import styles from './Panel.module.css';

type Props = {
  // Usually text; a skeleton may pass a grey line.
  title?: ReactNode;
  // Right side of the header, e.g. a link or a filter.
  action?: ReactNode;
  // Body padding; tables usually go edge to edge.
  padded?: boolean;
  className?: string;
  children: ReactNode;
};

/** Solid content surface with an optional header row. */
export function Panel({ title, action, padded = true, className, children }: Props) {
  return (
    <section className={[styles.panel, className].filter(Boolean).join(' ')}>
      {title || action ? (
        <header className={styles.head}>
          {title ? <h2 className={styles.title}>{title}</h2> : <span />}
          {action}
        </header>
      ) : null}
      <div className={padded ? styles.body : undefined}>{children}</div>
    </section>
  );
}

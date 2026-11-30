import { EmptyState } from '../ui/EmptyState';
import { Panel } from '../ui/Panel';
import styles from './Page.module.css';

// Stand-in until the screen's own task lands.
export function Placeholder({ title }: { title: string }) {
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
      </div>
      <Panel>
        <EmptyState title="Yakında" description="Bu ekran henüz hazır değil." />
      </Panel>
    </div>
  );
}

import { Link } from 'react-router';
import { EmptyState } from '../ui/EmptyState';
import { Panel } from '../ui/Panel';
import { roleHome } from './nextPath';
import { useSession } from './useSession';
import styles from './Page.module.css';

// Also shown for wrong-role and foreign URLs, so it does not reveal whether the page exists.
export function NotFound() {
  const { user } = useSession();
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h1 className={styles.title}>Sayfa bulunamadı</h1>
      </div>
      <Panel>
        <EmptyState
          title="Bu sayfa yok ya da erişiminiz yok."
          description="Adresi kontrol edin veya ana sayfaya dönün."
          action={<Link to={roleHome(user?.role)}>Ana sayfaya dön</Link>}
        />
      </Panel>
    </div>
  );
}

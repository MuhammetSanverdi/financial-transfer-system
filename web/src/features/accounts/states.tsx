import { ApiError } from '../../api/errors';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Spinner } from '../../ui/Spinner';
import styles from './states.module.css';

// Shared loading / error / empty bodies for screens that read the customer's accounts.

export function Loading() {
  return (
    <div className={styles.loading}>
      <Spinner />
    </div>
  );
}

export function LoadError({ error, onRetry, title = 'Bilgiler yüklenemedi.' }: { error: Error; onRetry: () => void; title?: string }) {
  const detail = error instanceof ApiError ? error.title : 'Beklenmeyen bir hata oluştu.';
  return (
    <div role="alert">
      <EmptyState title={title} description={detail} action={<Button onClick={onRetry}>Tekrar dene</Button>} />
    </div>
  );
}

export function NoAccounts({ onOpen }: { onOpen: () => void }) {
  return (
    <EmptyState
      title="Henüz hesabınız yok."
      description="İlk hesabınızı açın; para birimini siz seçersiniz."
      action={<Button onClick={onOpen}>Hesap aç</Button>}
    />
  );
}

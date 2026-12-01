import { errorText } from '../../api/errors';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Skeleton } from '../../ui/Skeleton';

// Shared loading / error / empty bodies for screens that read the customer's accounts.

// A skeleton of the rows (and figure tiles) that are coming, so the layout does not jump.
export function Loading({ rows = 5, tiles = 0 }: { rows?: number; tiles?: number }) {
  return <Skeleton rows={rows} tiles={tiles} />;
}

export function LoadError({ error, onRetry, title = 'Bilgiler yüklenemedi.' }: { error: Error; onRetry: () => void; title?: string }) {
  return (
    <div role="alert">
      <EmptyState title={title} description={errorText(error)} action={<Button onClick={onRetry}>Tekrar dene</Button>} />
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

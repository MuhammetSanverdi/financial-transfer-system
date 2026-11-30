import { useEffect, useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { session } from './api/session';
import { Providers } from './app/Providers';
import { AppRouter, routes } from './app/router';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { Spinner } from './ui/Spinner';
import page from './app/Page.module.css';

type Boot = 'loading' | 'ready' | 'error';

export function App() {
  const [router] = useState(() => createBrowserRouter(routes));
  const [boot, setBoot] = useState<Boot>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    // Restores the session from the refresh cookie. A rejected cookie means signed out;
    // a transient failure (network, 5xx, 429) offers a retry instead of a possibly needless login.
    session.refresh().then(
      () => active && setBoot('ready'),
      () => active && setBoot('error'),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  if (boot === 'loading') {
    return (
      <div className={page.boot}>
        <Spinner size={28} label="Oturum yükleniyor" />
      </div>
    );
  }

  if (boot === 'error') {
    return (
      <div className={page.boot}>
        <EmptyState
          title="Sunucuya ulaşılamadı."
          description="Bağlantınızı kontrol edip tekrar deneyin."
          action={
            <Button
              onClick={() => {
                setBoot('loading');
                setAttempt((n) => n + 1);
              }}
            >
              Tekrar dene
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <Providers>
      <AppRouter router={router} />
    </Providers>
  );
}

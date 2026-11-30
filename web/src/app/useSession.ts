import { useSyncExternalStore } from 'react';
import { session } from '../api/session';

export function useSession() {
  const current = useSyncExternalStore(session.subscribe, session.snapshot);
  return { user: current?.user ?? null, mustChangePassword: current?.mustChangePassword ?? false };
}

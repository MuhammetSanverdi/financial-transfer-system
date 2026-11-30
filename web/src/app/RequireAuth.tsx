import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { NotFound } from './NotFound';
import { loginPath } from './nextPath';
import { useSession } from './useSession';

export const CHANGE_PASSWORD_PATH = '/sifre-degistir';

type Props = {
  role?: 'Customer' | 'Admin';
  children?: ReactNode;
};

export function RequireAuth({ role, children }: Props) {
  const { user, mustChangePassword } = useSession();
  const location = useLocation();

  const here = location.pathname + location.search + location.hash;

  if (!user) return <Navigate to={loginPath(here)} replace />;
  if (mustChangePassword && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={`${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(here)}`} replace />;
  }
  if (role && user.role !== role) return <NotFound />;
  return children ?? <Outlet />;
}

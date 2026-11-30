import { flushSync } from 'react-dom';
import { Navigate, RouterProvider, type DataRouter, type RouteObject } from 'react-router';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { roleHome } from './nextPath';
import { NotFound } from './NotFound';
import { Placeholder } from './Placeholder';
import { RequireAuth } from './RequireAuth';
import { Shell } from './Shell';
import { useSession } from './useSession';

// "/" is the customer overview; an admin is sent to the admin home instead of a not-found page.
function Home() {
  const { user } = useSession();
  if (user?.role === 'Admin') return <Navigate to={roleHome('Admin')} replace />;
  return <Placeholder title="Özet" />;
}

export const routes: RouteObject[] = [
  { path: '/giris', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <Shell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Home /> },
      { path: 'sifre-degistir', element: <ChangePasswordPage /> },
      { path: 'raporlar', element: <Placeholder title="Raporlar" /> },
      { path: 'islemler/:transactionNumber', element: <Placeholder title="İşlem detayı" /> },
      {
        element: <RequireAuth role="Customer" />,
        children: [
          { path: 'hesaplar', element: <Placeholder title="Hesaplarım" /> },
          { path: 'hesaplar/:id', element: <Placeholder title="Hesap detayı" /> },
          { path: 'transfer', element: <Placeholder title="Transfer" /> },
          { path: 'toplu-transfer', element: <Placeholder title="Toplu transfer" /> },
        ],
      },
      {
        element: <RequireAuth role="Admin" />,
        children: [
          { path: 'yonetim/musteriler', element: <Placeholder title="Müşteriler" /> },
          { path: 'yonetim/musteriler/:id', element: <Placeholder title="Müşteri detayı" /> },
          { path: 'yonetim/islemler', element: <Placeholder title="İşlemler" /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];

// flushSync lets navigate(..., { flushSync: true }) commit before the next line runs (logout relies on it).
const syncDom = (fn: () => unknown) => {
  flushSync(fn);
  return undefined;
};

export function AppRouter({ router }: { router: DataRouter }) {
  return <RouterProvider router={router} flushSync={syncDom} />;
}

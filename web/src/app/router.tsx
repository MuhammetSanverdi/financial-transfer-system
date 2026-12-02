import { flushSync } from 'react-dom';
import { Navigate, RouterProvider, type DataRouter, type RouteObject } from 'react-router';
import { AccountsPage } from '../features/accounts/AccountsPage';
import { BatchTransferPage } from '../features/batch/BatchTransferPage';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { AccountDetailPage } from '../features/history/AccountDetailPage';
import { TransactionDetailPage } from '../features/history/TransactionDetailPage';
import { OverviewPage } from '../features/overview/OverviewPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { TransferRedirect } from '../features/transfer/SendMoney';
import { roleHome } from './nextPath';
import { NotFound } from './NotFound';
import { CustomersPage } from '../features/admin-customers/CustomersPage';
import { CustomerDetailPage } from '../features/admin-customers/CustomerDetailPage';
import { TransactionsPage } from '../features/admin-transactions/TransactionsPage';
import { BatchesPage } from '../features/admin-batches/BatchesPage';
import { BatchDetailPage } from '../features/admin-batches/BatchDetailPage';
import { RequireAuth } from './RequireAuth';
import { Shell } from './Shell';
import { useSession } from './useSession';

// "/" is the customer overview; an admin is sent to the admin home instead of a not-found page.
function Home() {
  const { user } = useSession();
  if (user?.role === 'Admin') return <Navigate to={roleHome('Admin')} replace />;
  return <OverviewPage />;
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
      { path: 'raporlar', element: <ReportsPage /> },
      { path: 'hesaplar/:id', element: <AccountDetailPage /> },
      { path: 'islemler/:transactionNumber', element: <TransactionDetailPage /> },
      {
        element: <RequireAuth role="Customer" />,
        children: [
          { path: 'hesaplar', element: <AccountsPage /> },
          // The old page; sending money is the shell's modal now.
          { path: 'transfer', element: <TransferRedirect /> },
          { path: 'toplu-transfer', element: <BatchTransferPage /> },
        ],
      },
      {
        element: <RequireAuth role="Admin" />,
        children: [
          { path: 'yonetim/musteriler', element: <CustomersPage /> },
          { path: 'yonetim/musteriler/:id', element: <CustomerDetailPage /> },
          { path: 'yonetim/islemler', element: <TransactionsPage /> },
          { path: 'yonetim/toplu-transferler', element: <BatchesPage /> },
          { path: 'yonetim/toplu-transferler/:id', element: <BatchDetailPage /> },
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

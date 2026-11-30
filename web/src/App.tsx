import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { ToastProvider } from './ui/Toast';

const queryClient = new QueryClient();
const router = createBrowserRouter([{ path: '/', element: <h1>FinancialTransfer</h1> }]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}

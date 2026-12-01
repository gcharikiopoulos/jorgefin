import { lazy, Suspense } from 'react';
import { Box, Skeleton } from '@mui/material';
import { Admin, CustomRoutes, Resource } from 'react-admin';
import { Route } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { dataProvider } from './dataProvider.js';
import { authProvider } from './authProvider.js';
import { lightTheme, darkTheme } from './theme.js';
import { Layout } from './Layout.jsx';
import { LoginPage } from './LoginPage.jsx';
import { NotAuthorised } from './NotAuthorised.jsx';
import { Overview } from './dashboard/Overview.jsx';
// The Overview shares its charts with Reports, so Reports loads with it.
import { Reports } from './dashboard/Dashboard.jsx';

// Pages other than the Overview load when first opened, so the app starts with
// less to download. The service worker still caches them all for offline use.
const page = (load, name) => {
  const Lazy = lazy(() => load().then((m) => ({ default: m[name] })));
  return function Page(props) {
    return <Suspense fallback={<Box sx={{ p: 3 }}><Skeleton variant="rounded" height={320} /></Box>}><Lazy {...props} /></Suspense>;
  };
};
const TransactionList = page(() => import('./transactions/TransactionList.jsx'), 'TransactionList');
const ReviewList = page(() => import('./review/ReviewList.jsx'), 'ReviewList');
const CategoryList = page(() => import('./categories/CategoryList.jsx'), 'CategoryList');
const Expenses = page(() => import('./expenses/Expenses.jsx'), 'Expenses');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Network errors: retry twice. 401/403: retry once, which picks up a refreshed token.
      retry: (count, error) => (error?.status === 401 || error?.status === 403 ? count < 1 : count < 2 && !error?.status),
    },
  },
});

export function App() {
  return (
    <Admin
      title="Finance"
      dataProvider={dataProvider}
      authProvider={authProvider}
      queryClient={queryClient}
      dashboard={Overview}
      layout={Layout}
      loginPage={LoginPage}
      defaultTheme="light"
      lightTheme={lightTheme}
      darkTheme={darkTheme}
      requireAuth
      disableTelemetry
    >
      <Resource name="transactions" list={TransactionList} options={{ label: 'Transactions' }} />
      <Resource name="review" list={ReviewList} options={{ label: 'Review' }} />
      <Resource name="categories" list={CategoryList} options={{ label: 'Categories' }} recordRepresentation="name" />
      <CustomRoutes>
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/reports" element={<Reports />} />
      </CustomRoutes>
      <CustomRoutes noLayout>
        <Route path="/not-authorised" element={<NotAuthorised />} />
      </CustomRoutes>
    </Admin>
  );
}

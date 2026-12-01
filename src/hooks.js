// Shared queries. React Query caches them, so every screen reuses one fetch.

import { useDataProvider } from 'react-admin';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isMock } from './backend.js';

export function useCategories() {
  const dataProvider = useDataProvider();
  return useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => (await dataProvider.getList('categories', { pagination: { page: 1, perPage: 500 }, sort: { field: 'sort_order', order: 'ASC' }, filter: {} })).data,
    staleTime: 5 * 60_000,
  });
}

// Accounts [{ id, bank, name, kind }], and a lookup from id to name.
export function useAccounts() {
  const dataProvider = useDataProvider();
  return useQuery({ queryKey: ['accounts'], queryFn: () => dataProvider.getAccounts(), staleTime: 5 * 60_000 });
}

export function useAccountName() {
  const { data: accounts = [] } = useAccounts();
  return (id) => accounts.find((a) => String(a.id) === String(id))?.name || '';
}

// v_monthly_summary rows, newest first.
export function useMonths() {
  const dataProvider = useDataProvider();
  return useQuery({ queryKey: ['monthly-summary'], queryFn: () => dataProvider.getMonthlySummary() });
}

// Refreshes everything that depends on categories after a write.
export function useRefreshAfterWrite() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

// How up to date each account is. Per account: where its data comes from (feed),
// the last day it has transactions for (through), and whether it has gone quiet:
//   stale    no transactions for longer than its feed allows (alerts 21 days,
//            statements 35 days), but active in the last 120 days. Investments
//            are entered by hand now and then, so they are never stale.
//   dormant  nothing for 120 days (e.g. a closed account): shown, never warned about.
// alertsQuiet: no bank alert on any account for 4 days, so the email import may be
// down. The demo measures from its latest transaction instead of today.
export const STALE_DAYS = { alerts: 21, statements: 35 };
const DORMANT_DAYS = 120;
const ALERTS_QUIET_DAYS = 4;

export function useAccountStatus() {
  const dataProvider = useDataProvider();
  return useQuery({
    queryKey: ['account-status'],
    queryFn: async () => {
      const rows = await dataProvider.getAccountStatus();
      const latest = rows.reduce((m, r) => (r.through && r.through.slice(0, 10) > m ? r.through.slice(0, 10) : m), '');
      const today = isMock && latest ? new Date(`${latest}T12:00:00Z`) : new Date();
      const age = (d) => (d ? Math.floor((today - new Date(`${String(d).slice(0, 10)}T12:00:00Z`)) / 86_400_000) : Infinity);
      const accounts = rows.map((r) => {
        const feed = age(r.last_alert) <= 60 ? 'alerts' : r.last_statement ? 'statements' : r.last_manual ? 'manual' : 'none';
        const days = age(r.through);
        const limit = STALE_DAYS[feed];
        return {
          ...r,
          through: r.through ? String(r.through).slice(0, 10) : null,
          feed,
          days,
          dormant: days > DORMANT_DAYS,
          stale: r.kind !== 'investment' && !!limit && days > limit && days <= DORMANT_DAYS,
        };
      });
      const lastAlert = rows.reduce((m, r) => (r.last_alert && String(r.last_alert).slice(0, 10) > m ? String(r.last_alert).slice(0, 10) : m), '');
      return { accounts, lastAlert: lastAlert || null, alertsQuiet: !!lastAlert && age(lastAlert) > ALERTS_QUIET_DAYS };
    },
    staleTime: 5 * 60_000,
  });
}

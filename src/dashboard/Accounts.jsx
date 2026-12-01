// How up to date each account is (Overview): where its data comes from, the last
// day it has transactions for, and a warning when one has gone quiet.

import { Box, Skeleton, Stack, Typography } from '@mui/material';
import { useAccountStatus } from '../hooks.js';
import { formatDayMonth, formatDate } from '../format.js';

const FEED = { alerts: 'Bank alerts', statements: 'Statements', manual: 'Entered by hand', none: 'No data yet' };

const fix = (a) => (a.feed === 'statements' ? 'upload its latest statement' : a.feed === 'alerts' ? 'check that its alert emails still arrive' : 'add what changed');

// The banner above the figures: only when something needs doing.
export function AccountsBanner() {
  const { data } = useAccountStatus();
  if (!data) return null;
  const stale = data.accounts.filter((a) => a.stale);
  const lines = [
    ...(data.alertsQuiet ? [<><b>No bank alerts since {formatDayMonth(data.lastAlert)}</b>: the email import may have stopped.</>] : []),
    ...stale.map((a) => <><b>{a.name}</b> has nothing after {formatDayMonth(a.through)}: {fix(a)}.</>),
  ];
  if (!lines.length) return null;
  return (
    <Box role="status" sx={{ px: { xs: 2, sm: 2.5 }, py: { xs: 1.25, sm: 1.5 }, borderRadius: '12px', bgcolor: 'cockpit.warnBg', border: 1, borderColor: 'cockpit.warn', color: 'cockpit.warn', fontSize: { xs: 14, sm: 15 }, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {lines.map((l, i) => <span key={i}>{l}</span>)}
    </Box>
  );
}

// Every account but investments, with its feed and how far its data goes.
export function AccountsList() {
  const { data, isPending } = useAccountStatus();
  if (isPending) return <Skeleton variant="rounded" height={160} />;
  const accounts = (data?.accounts || []).filter((a) => a.kind !== 'investment' && a.txn_count > 0);
  return accounts.map((a) => {
    const tone = a.stale ? 'cockpit.warn' : a.dormant ? 'cockpit.tx3' : 'cockpit.pos';
    return (
      <Stack key={a.account_id} direction="row" sx={{ alignItems: 'center', gap: 1.25, py: 1, borderTop: 1, borderColor: 'cockpit.line' }}>
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', bgcolor: tone }} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography sx={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</Typography>
          <Typography sx={{ fontSize: 13, color: 'cockpit.tx3' }}>{FEED[a.feed]}{a.dormant ? ' · no activity lately' : ''}</Typography>
        </Box>
        <Box sx={{ textAlign: 'right', flex: 'none' }} title={a.through ? `Transactions up to ${formatDate(a.through)}` : undefined}>
          <Typography sx={{ fontSize: 13, color: 'cockpit.tx3' }}>Up to</Typography>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: a.stale ? 'cockpit.warn' : 'cockpit.tx' }}>{a.through ? formatDayMonth(a.through) : '—'}</Typography>
        </Box>
      </Stack>
    );
  });
}

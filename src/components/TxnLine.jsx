// The pieces every transaction row is built from, so the views can't drift apart:
// the Ledger, the side panels' transaction lists, Review, Expenses, the month
// comparison and the Overview all render a transaction's name with TxnTitle and
// its details (date, category, split, account, note) with TxnMeta. The account
// is always part of TxnMeta: a row that shows a transaction shows where the money
// went in or out.

import { Box, Stack } from '@mui/material';
import { CategoryTag } from './CategoryTag.jsx';
import { Mono } from '../dashboard/parts.jsx';
import { useAccountName } from '../hooks.js';
import { formatDayMonth, formatTime, txnName } from '../format.js';
import { num } from '../backend.js';

// How many parts a split transaction has (the unsplit rest counts as one).
export const splitParts = (t) => (t.split_count > 0 ? t.split_count + (num(t.split_total) < num(t.amount) ? 1 : 0) : 0);

// The name: the merchant when known (bold), else the bank's text (lighter).
export function TxnTitle({ t, clamp = 2, sx }) {
  const { name } = txnName(t);
  return (
    <Box component="span" title={name}
      sx={{ display: '-webkit-box', WebkitLineClamp: clamp, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', lineHeight: 1.3, fontWeight: 600, ...(t.merchant_name ? {} : { fontWeight: 500, color: 'cockpit.tx2' }), ...sx }}>
      {name}
    </Box>
  );
}

// Account names for a list of ids ("Everyday account · Savings").
export function useAccountNames() {
  const accountName = useAccountName();
  return (ids = []) => ids.map(accountName).filter(Boolean).join(' · ');
}

// The details line under a transaction's name.
//   date      'day' (12 Mar), 'time' (14:05), 'both' or false
//   category  true for the category tag, false when the view already says it;
//             categoryLabel overrides the name shown
//   note      the transaction's own note; extra: any other text the view adds
//   show      per piece, a responsive `display` value, for pieces a wider screen
//             shows in a column of its own: show={{ date: { xs: 'inline-flex', sm: 'none' } }}
export function TxnMeta({ t, date = 'day', category = true, categoryLabel, split = true, note = false, extra, show = {}, sx }) {
  const accountName = useAccountName();
  const day = formatDayMonth(t.txn_date);
  const time = formatTime(t.txn_at);
  const when = date === 'day' ? day : date === 'time' ? time : date === 'both' ? [day, time].filter(Boolean).join(' ') : '';
  const parts = splitParts(t);
  const account = accountName(t.account_id);
  const vis = (key) => (show[key] ? { display: show[key] } : {});
  return (
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: '2px 8px', minWidth: 0, fontSize: 12.5, fontWeight: 400, lineHeight: 1.4, color: 'cockpit.tx3', whiteSpace: 'normal', ...sx }}>
      {when && <Mono sx={{ fontSize: 'inherit', ...vis('date') }}>{when}</Mono>}
      {category && <CategoryTag wrap categoryId={t.category_id} name={categoryLabel ?? t.category} color={t.color} sx={{ px: 0.75, minHeight: 20, fontSize: 12.5, ...vis('category') }} />}
      {split && parts > 0 && <Box component="span" sx={vis('split')}>Split · {parts}</Box>}
      {account && <Box component="span" sx={{ color: 'cockpit.tx2', ...vis('account') }}>{account}</Box>}
      {note && t.note && <Box component="span" sx={{ overflowWrap: 'anywhere', ...vis('note') }}>{t.note}</Box>}
      {extra && <Box component="span" sx={{ overflowWrap: 'anywhere' }}>{extra}</Box>}
    </Stack>
  );
}

// The account a transaction is on, for an Account column in a table.
export function TxnAccount({ t }) {
  const accountName = useAccountName();
  const name = accountName(t.account_id);
  return <Box component="span" title={name}>{name || '—'}</Box>;
}

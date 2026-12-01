// The transaction panel, the same wherever a transaction is opened: facts, the
// shared categorise form, split, and that description's history.

import { Box, Button, IconButton, Stack } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useDataProvider } from 'react-admin';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { CategoryTag } from '../components/CategoryTag.jsx';
import { SplitEditor } from '../components/SplitEditor.jsx';
import { CategoriseForm } from '../components/CategoriseForm.jsx';
import { Label, Mono } from '../dashboard/parts.jsx';
import { amount, formatDate, formatShortMonth, formatTime, parseDate, signedAmount, sourceLabel, txnName, txnTypeLabel } from '../format.js';
import { useAccountName } from '../hooks.js';
import { num } from '../backend.js';

const weekday = new Intl.DateTimeFormat('el-GR', { weekday: 'short' });

// Every transaction with this description: monthly totals for the last six months.
function useHistory(transaction) {
  const dataProvider = useDataProvider();
  const norm = transaction?.description_norm;
  return useQuery({
    queryKey: ['description-history', norm],
    enabled: !!norm,
    queryFn: async () => (await dataProvider.getList('transactions', { pagination: { page: 1, perPage: 500 }, sort: { field: 'txn_date', order: 'DESC' }, filter: { description_norm: norm } })).data,
  });
}

function History({ transaction, onShowAll }) {
  const query = useHistory(transaction);
  if (!query.data) return null;
  const rows = query.data;
  const end = parseDate(transaction.txn_date);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(end.getFullYear(), end.getMonth() - 5 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const totals = months.map((m) => rows.filter((r) => r.txn_date.slice(0, 7) === m.slice(0, 7)).reduce((s, r) => s + Math.abs(num(r.signed_amount)), 0));
  const max = Math.max(...totals, 1);
  const first = rows[rows.length - 1];
  const avg = rows.reduce((s, r) => s + Math.abs(num(r.signed_amount)), 0) / rows.length;
  return (
    <Box>
      <Label component="div" sx={{ mb: 0.625 }}>Same description · history</Label>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: 34, borderBottom: 1, borderColor: 'cockpit.line2' }} aria-hidden>
        {totals.map((v, i) => <Box key={months[i]} title={`${formatShortMonth(months[i])} · ${amount(v)} €`} sx={{ flex: '1 1 0', height: `${(v / max) * 100}%`, borderRadius: '3px 3px 0 0', bgcolor: i === 5 ? 'primary.main' : 'cockpit.line2' }} />)}
      </Box>
      <Mono sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'cockpit.tx3', mt: '3px' }}>
        {months.map((m) => <span key={m}>{formatShortMonth(m)}</span>)}
      </Mono>
      <Mono component="div" sx={{ fontSize: 13, color: 'cockpit.tx3', mt: 0.75, '& b': { color: 'cockpit.tx', fontWeight: 600 } }}>
        <b>{rows.length}</b> {rows.length === 1 ? 'time' : 'times'} · avg <b>{amount(avg)}</b> · first <b>{formatDate(first.txn_date)}</b>
      </Mono>
      {rows.length > 1 && onShowAll && (
        <Button size="small" onClick={() => onShowAll(transaction.description_norm)} sx={{ mt: 0.5, px: 0, minHeight: 32 }}>
          Show all {rows.length} transactions ›
        </Button>
      )}
    </Box>
  );
}

export function Fact({ k, children }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr)', columnGap: 1, alignItems: 'baseline', py: 0.875, borderBottom: 1, borderColor: 'cockpit.line' }}>
      <Label>{k}</Label>
      <Box sx={{ fontSize: 14, minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Box>
    </Box>
  );
}

// The bar on top of every panel: its title, previous / next, and close.
export function PanelBar({ title, onPrev, onNext, onClose }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, height: { xs: 52, md: 40 }, px: 1.5, '& .MuiIconButton-root': { p: { xs: '10px', md: '6px' } }, borderBottom: 1, borderColor: 'cockpit.line', flex: 'none' }}>
      <Box sx={{ fontSize: 15, fontWeight: 600 }}>{title}</Box>
      <Box sx={{ flexGrow: 1 }} />
      <IconButton aria-label="Previous (K)" onClick={onPrev} disabled={!onPrev}><KeyboardArrowUpIcon sx={{ fontSize: 20 }} /></IconButton>
      <IconButton aria-label="Next (J)" onClick={onNext} disabled={!onNext}><KeyboardArrowDownIcon sx={{ fontSize: 20 }} /></IconButton>
      <IconButton aria-label="Close (Esc)" onClick={onClose}><CloseIcon sx={{ fontSize: 20 }} /></IconButton>
    </Stack>
  );
}

export function Inspector({ transaction: t, onClose, onPrev, onNext, onShowAll, splitOpen = false }) {
  const accountName = useAccountName();
  if (!t) return null;
  const { name, detail } = txnName(t);
  const unc = t.category_id == null;
  const credit = t.direction === 'credit';
  const date = parseDate(t.txn_date);

  const splitBox = t.direction !== 'credit' && (
    <Box>
      <Box sx={{ fontSize: 15, fontWeight: 600, mb: 1 }}>Split</Box>
      <SplitEditor transaction={t} startOpen={splitOpen} />
    </Box>
  );
  return (
    <Box component="aside" aria-label="Selected transaction" sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, bgcolor: 'cockpit.panel', height: '100%' }}>
      <PanelBar title="Transaction" onPrev={onPrev} onNext={onNext} onClose={onClose} />

      <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.75, overflow: 'auto' }}>
        <Box>
          {unc
            ? <Mono component="div" sx={{ fontSize: 13.5, fontWeight: 500, color: 'cockpit.warn' }}>No category yet</Mono>
            : <CategoryTag categoryId={t.category_id} name={t.category} color={t.color} />}
          <Box sx={{ fontSize: 16, fontWeight: 600, mt: 0.75, overflowWrap: 'anywhere', ...(t.merchant_name ? {} : { fontFamily: (th) => th.typography.fontFamily }) }}>{name}</Box>
          {detail && <Mono component="div" sx={{ fontSize: 13, color: 'cockpit.tx3', overflowWrap: 'anywhere' }}>{detail}</Mono>}
          <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.75, mt: 0.5 }}>
            <Mono sx={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.01em', color: credit ? 'cockpit.pos' : 'cockpit.tx' }}>{signedAmount(t.signed_amount)}</Mono>
            <Mono sx={{ fontSize: 15, color: 'cockpit.tx3' }}>€</Mono>
          </Stack>
        </Box>

        <Box>
          <Fact k="Date"><Mono>{weekday.format(date)} {formatDate(t.txn_date)}{formatTime(t.txn_at) ? ` · ${formatTime(t.txn_at)}` : ''}</Mono></Fact>
          {t.posting_date && t.posting_date !== t.txn_date && <Fact k="Posted"><Mono>{formatDate(t.posting_date)}</Mono></Fact>}
          {t.value_date && t.value_date !== t.txn_date && <Fact k="Value date"><Mono>{formatDate(t.value_date)}</Mono></Fact>}
          <Fact k="Account"><Box component="span" sx={{ fontWeight: 600 }}>{accountName(t.account_id) || '—'}</Box>{t.direction === 'credit' ? ' · money in' : ' · money out'}</Fact>
          {txnTypeLabel(t.txn_type) && <Fact k="Type">{txnTypeLabel(t.txn_type)}</Fact>}
          {t.source && <Fact k="Source">{sourceLabel(t.source)}</Fact>}
          <Fact k="Category by">{t.category_source === 'rule' ? 'Rule' : t.category_source === 'manual' ? 'You' : <Box component="span" sx={{ color: 'cockpit.tx3', fontStyle: 'italic' }}>not set</Box>}</Fact>
          {t.description && <Fact k="Bank text"><Mono sx={{ fontSize: 13, color: 'cockpit.tx2' }}>{t.description}</Mono></Fact>}
        </Box>

        {splitOpen && splitBox}

        <CategoriseForm transaction={t} />

        {!splitOpen && splitBox}

        <History transaction={t} onShowAll={onShowAll} />
      </Box>
    </Box>
  );
}

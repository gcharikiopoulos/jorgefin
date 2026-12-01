import { useState } from 'react';
import { Box, Stack } from '@mui/material';
import { CategoriseForm } from './CategoriseForm.jsx';
import { PanelTransactions } from './SidePanel.jsx';
import { Fact, PanelBar } from '../transactions/Inspector.jsx';
import { Mono } from '../dashboard/parts.jsx';
import { formatDate, normalizeText, signedAmount } from '../format.js';
import { MIN_PREFIX, useDebounced } from './PrefixField.jsx';
import { useAccountNames } from './TxnLine.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Side panel for a Review group (transactions with the same text). Built like the
// transaction panel: the same bar, name and amount (the group's net), facts, the
// shared categorise form, then the transactions its rule would categorise.
export function CategorizePanel({ item, onClose, onSaved, onPrev, onNext }) {
  const accountNames = useAccountNames();
  const [cover, setCover] = useState({ scope: 'same', prefix: '' });
  const previewPrefix = normalizeText(useDebounced(cover.prefix));

  // The rule matches on the text only (either direction) and leaves transactions
  // categorised by hand alone.
  const prefixOn = cover.scope === 'prefix' && previewPrefix.length >= MIN_PREFIX;
  const filter = prefixOn ? { description_prefix: previewPrefix } : { description_norm: item.description_norm };
  const net = Number(item.net_amount);
  const outN = Number(item.debit_count), inN = Number(item.credit_count);

  return (
    <Box component="aside" aria-label="Selected group" sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, bgcolor: 'cockpit.panel' }}>
      <PanelBar title="Transactions with this text" onPrev={onPrev} onNext={onNext} onClose={onClose} />
      <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.75 }}>
        <Box>
          <Mono component="div" sx={{ fontSize: 13.5, fontWeight: 500, color: 'cockpit.warn' }}>No category yet</Mono>
          <Box sx={{ fontSize: 16, fontWeight: 600, mt: 0.75, overflowWrap: 'anywhere' }}>{item.sample_description || item.description_norm}</Box>
          <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.75, mt: 0.5 }}>
            <Mono sx={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.01em', color: net > 0 ? 'cockpit.pos' : 'cockpit.tx' }}>{signedAmount(net)}</Mono>
            <Mono sx={{ fontSize: 15, color: 'cockpit.tx3' }}>€ net</Mono>
          </Stack>
        </Box>
        <Box>
          <Fact k="Transactions">{plural(Number(item.txn_count), 'transaction')}{outN && inN ? ` · ${outN} out · ${inN} in` : inN ? ' · money in' : ' · money out'}</Fact>
          <Fact k={item.account_ids?.length > 1 ? 'Accounts' : 'Account'}><Box component="span" sx={{ fontWeight: 600 }}>{accountNames(item.account_ids) || '—'}</Box></Fact>
          <Fact k="Seen"><Mono>{item.first_seen === item.last_seen ? formatDate(item.first_seen) : `${formatDate(item.first_seen)} – ${formatDate(item.last_seen)}`}</Mono></Fact>
          <Fact k="Bank text"><Mono sx={{ fontSize: 13, color: 'cockpit.tx2' }}>{item.description_norm}</Mono></Fact>
        </Box>
        <CategoriseForm group={item} onScope={setCover} onSaved={() => onSaved?.(item)} />
      </Box>
      <PanelTransactions
        key={`${item.id}|${prefixOn ? previewPrefix : ''}`}
        title={prefixOn ? 'Starting with this text' : 'With this text'}
        filter={filter}
        note={(r) => (r.category_source === 'manual' ? 'set by hand · keeps its category' : '')}
      />
    </Box>
  );
}

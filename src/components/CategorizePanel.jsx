import { useState } from 'react';
import { Box } from '@mui/material';
import { CategoriseForm } from './CategoriseForm.jsx';
import { PanelHeader, PanelTransactions } from './SidePanel.jsx';
import { normalizeText, signedAmount } from '../format.js';
import { MIN_PREFIX, useDebounced } from './PrefixField.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Side panel for a Review group (transactions with the same description): the
// shared categorise form, then the transactions its rule would categorise.
export function CategorizePanel({ item, onClose, onSaved }) {
  const [cover, setCover] = useState({ scope: 'same', prefix: '' });
  const previewPrefix = normalizeText(useDebounced(cover.prefix));

  // The rule matches on the description only (either direction) and leaves
  // transactions categorised by hand alone.
  const prefixOn = cover.scope === 'prefix' && previewPrefix.length >= MIN_PREFIX;
  const filter = prefixOn ? { description_prefix: previewPrefix } : { description_norm: item.description_norm };

  return (
    <>
      <PanelHeader
        tag="Review"
        title={item.sample_description || item.description_norm}
        subtitle={[
          plural(Number(item.txn_count), 'transaction'),
          Number(item.debit_count) && Number(item.credit_count) ? `${item.debit_count} out · ${item.credit_count} in` : '',
          `net ${signedAmount(item.net_amount)} €`,
        ].filter(Boolean).join(' · ')}
        onClose={onClose}
      />
      <Box sx={{ mx: 1.5, mb: 1.5 }}>
        <CategoriseForm group={item} onScope={setCover} onSaved={() => onSaved?.(item)} />
      </Box>
      <PanelTransactions
        key={`${item.id}|${prefixOn ? previewPrefix : ''}`}
        title={prefixOn ? 'Starting with this text' : 'With this text'}
        filter={filter}
        note={(r) => (r.category_source === 'manual' ? 'set by hand · keeps its category' : '')}
      />
    </>
  );
}

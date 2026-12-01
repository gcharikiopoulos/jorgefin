// The one categorise form, used wherever a category is set: the transaction panel
// (Ledger, Review › Cash & other, any transaction opened from a side panel) and
// Review › Uncategorised, which works on a group of identical descriptions.
//
// Category, then a note (one transaction only), then what it applies to:
//   This one            only this transaction (not offered for a group)
//   All N with this text a rule on the exact description, now and in future imports
//   Starts with …       a rule on the start of the description
// A rule can also name the merchant. Transactions you categorised by hand keep
// their category whatever a rule says.

import { useEffect, useState } from 'react';
import { Alert, Box, Button, TextField } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useDataProvider, useNotify, useRefresh } from 'react-admin';
import { CategorySelect } from './CategorySelect.jsx';
import { Label, Mono } from '../dashboard/parts.jsx';
import { normalizeText, suggestPrefix } from '../format.js';
import { MIN_PREFIX, PrefixField, Segments } from './PrefixField.jsx';
import { useRefreshAfterWrite } from '../hooks.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// How many other transactions share this one's description, and how many of those
// were categorised by hand (a rule leaves those alone).
export function useIdentical(transaction) {
  const dataProvider = useDataProvider();
  const norm = transaction?.description_norm;
  return useQuery({
    queryKey: ['identical', norm],
    enabled: !!norm,
    queryFn: async () => {
      const count = async (filter) => (await dataProvider.getList('transactions', { pagination: { page: 1, perPage: 1 }, sort: { field: 'id', order: 'ASC' }, filter: { description_norm: norm, ...filter } })).total;
      const [all, manual] = await Promise.all([count({}), count({ category_source: 'manual' })]);
      const selfManual = transaction.category_source === 'manual' ? 1 : 0;
      return { others: Math.max(0, all - 1), manualOthers: Math.max(0, manual - selfManual) };
    },
  });
}

// Descriptions that end in a reference code (SPOTIFY P36DD67B53) default to
// "Starts with" for a group, so one rule catches every month's charge.
function defaultScope(group, description) {
  if (!group) return 'one';
  const suggestion = suggestPrefix(description);
  return suggestion.length >= MIN_PREFIX && suggestion !== normalizeText(description) ? 'prefix' : 'same';
}

// `transaction`: one transaction. `group`: a Review group ({ description_norm,
// txn_count }). `onScope({ scope, prefix })` reports what the rule would cover, for
// a preview list; `onSaved()` runs after a save.
export function CategoriseForm({ transaction, group, onScope, onSaved, autoFocus }) {
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const refresh = useRefresh();
  const refreshQueries = useRefreshAfterWrite();
  const description = (group || transaction)?.description_norm || '';
  const identical = useIdentical(group ? null : transaction);
  const [categoryId, setCategoryId] = useState(null);
  const [note, setNote] = useState('');
  const [scope, setScope] = useState('one');
  const [prefix, setPrefix] = useState('');
  const [merchant, setMerchant] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const key = group ? `g:${description}` : `t:${transaction?.id}`;
  useEffect(() => {
    setCategoryId(group ? null : transaction?.category_id ?? null);
    setNote(group ? '' : transaction?.note ?? '');
    setScope(defaultScope(group, description));
    setPrefix(suggestPrefix(description));
    setMerchant('');
    setError('');
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onScope?.({ scope, prefix }); }, [scope, prefix]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = group ? Number(group.txn_count) : (identical.data?.others ?? 0) + 1;
  const manualOthers = group ? 0 : identical.data?.manualOthers ?? 0;
  const options = [
    ...(group ? [] : [['one', 'This one']]),
    ...(total > 1 ? [['same', `All ${total} same`]] : group ? [['same', 'This text']] : []),
    ['prefix', 'Starts with'],
  ];
  const rule = scope !== 'one';

  const save = async (event) => {
    event.preventDefault();
    if (!categoryId) return setError('Choose a category.');
    const prefixNorm = normalizeText(prefix);
    if (scope === 'prefix' && prefixNorm.length < MIN_PREFIX) return setError(`The text needs at least ${MIN_PREFIX} characters.`);
    setSaving(true);
    setError('');
    try {
      if (transaction) await dataProvider.setCategory({ txnId: transaction.id, categoryId, note: note.trim() || null });
      if (rule) {
        const updated = await dataProvider.categorize({
          pattern: scope === 'prefix' ? prefixNorm : description,
          categoryId,
          merchantName: merchant.trim() || null,
          matchType: scope === 'prefix' ? 'prefix' : 'exact',
        });
        notify(`Category set on ${plural(updated + (transaction ? 1 : 0), 'transaction')}; future ones follow`, { type: 'success' });
      } else {
        notify('Category saved', { type: 'success' });
      }
      refreshQueries();
      refresh();
      onSaved?.();
    } catch (err) {
      console.error(err);
      setError(navigator.onLine ? 'Could not save. Please try again.' : 'You are offline.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box component="form" onSubmit={save} sx={{ borderRadius: '12px', p: 2, display: 'flex', flexDirection: 'column', gap: 1.25, bgcolor: 'cockpit.panel2' }}>
      <Box sx={{ fontSize: 15, fontWeight: 600 }}>Categorise</Box>
      <CategorySelect id="categorise-category" value={categoryId} onChange={setCategoryId} autoFocus={autoFocus} />
      {transaction && <TextField label="Note" value={note} onChange={(e) => setNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} fullWidth />}
      <Box>
        <Label component="div" sx={{ mb: 0.5 }}>Apply to</Label>
        <Segments fullWidth label="Apply to" value={scope} onChange={setScope} options={options} />
        <Mono component="div" sx={{ fontSize: 13, color: 'cockpit.tx3', mt: 0.75 }}>
          {scope === 'one' && 'Only this transaction.'}
          {scope === 'same' && <>Every transaction with exactly this text, now and in future imports.{manualOthers > 0 ? ` ${manualOthers} set by hand keep their category.` : ''}</>}
          {scope === 'prefix' && 'Every transaction whose text starts with this, now and in future imports.'}
        </Mono>
      </Box>
      {scope === 'same' && <Mono component="div" sx={{ fontSize: 13.5, color: 'cockpit.tx', overflowWrap: 'anywhere' }}>{description}</Mono>}
      {scope === 'prefix' && <PrefixField value={prefix} onChange={setPrefix} description={description} />}
      {rule && <TextField label="Merchant name (optional)" placeholder="e.g. Corner shop" value={merchant} onChange={(e) => setMerchant(e.target.value)} slotProps={{ htmlInput: { maxLength: 80 } }} fullWidth />}
      {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
      <Button type="submit" variant="contained" disabled={saving} fullWidth>
        {scope === 'one' ? 'Save' : scope === 'same' && total > 1 ? `Save for all ${total}` : 'Save and create rule'}
      </Button>
    </Box>
  );
}

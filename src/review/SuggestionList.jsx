// Review › Suggested rules: bank texts you have categorised by hand at least twice,
// always with the same category, that no rule covers yet. "Create rule" files
// every future transaction with that text the same way; "Dismiss" hides the
// suggestion for good (e.g. a generic text that only happened to match twice).

import { useState } from 'react';
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useDataProvider, useNotify } from 'react-admin';
import { CategoryTag } from '../components/CategoryTag.jsx';
import { useAccountNames } from '../components/TxnLine.jsx';
import { Label, Mono } from '../dashboard/parts.jsx';
import { useRefreshAfterWrite } from '../hooks.js';
import { amount, formatDayMonth, sameText } from '../format.js';
import { num } from '../backend.js';

export function useRuleSuggestions() {
  const dataProvider = useDataProvider();
  return useQuery({ queryKey: ['rule-suggestions'], queryFn: () => dataProvider.getRuleSuggestions() });
}

export function SuggestionList() {
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const refreshQueries = useRefreshAfterWrite();
  const accountNames = useAccountNames();
  const { data = [], isPending, isError, refetch } = useRuleSuggestions();
  const [busy, setBusy] = useState(null);

  const act = async (r, accept) => {
    setBusy(r.description_norm);
    try {
      if (accept) {
        await dataProvider.categorize({ pattern: r.description_norm, categoryId: r.category_id, matchType: 'exact' });
        notify(`Rule created: future “${r.sample_description}” go to ${r.category}`, { type: 'success' });
      } else {
        await dataProvider.dismissSuggestion(r.description_norm);
      }
      refreshQueries();
    } catch (err) {
      console.error(err);
      notify(navigator.onLine ? 'Could not save. Please try again.' : 'You are offline.', { type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Box sx={{ bgcolor: 'cockpit.panel', borderRadius: '14px', overflow: 'hidden' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 0.5, sm: 1.5 }, flexWrap: 'wrap', minHeight: 56, px: 2, py: 1.25 }}>
        <Label component="h1" sx={{ color: 'cockpit.tx', m: 0, fontSize: 17, fontWeight: 600 }}>Suggested rules</Label>
        <Box sx={{ flexGrow: 1 }} />
        <Label sx={{ width: { xs: '100%', sm: 'auto' } }}>Texts you categorised by hand the same way more than once. A rule does it for you next time.</Label>
      </Stack>
      {isPending && <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={160} /></Box>}
      {isError && (
        <Stack sx={{ p: 2, alignItems: 'flex-start', gap: 1 }} role="alert">
          <Typography color="error">{navigator.onLine ? 'Could not load the suggestions.' : 'You are offline.'}</Typography>
          <Button variant="outlined" onClick={() => refetch()}>Retry</Button>
        </Stack>
      )}
      {!isPending && !isError && !data.length && <Typography sx={{ color: 'cockpit.tx3', py: 6, textAlign: 'center' }}>No suggestions right now.</Typography>}
      {data.map((r) => {
        const lo = num(r.amount_min), hi = num(r.amount_max);
        return (
          <Box key={r.description_norm} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: { xs: 1, sm: 2 }, px: 2, py: 1.25, borderTop: 1, borderColor: 'cockpit.line' }}>
            <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
              <Box sx={{ fontWeight: 600, fontSize: 15, overflowWrap: 'anywhere' }}>{r.sample_description || r.description_norm}</Box>
              {!sameText(r.sample_description, r.description_norm) && <Mono component="div" sx={{ fontSize: 13, color: 'cockpit.tx3', overflowWrap: 'anywhere' }}>{r.description_norm}</Mono>}
              <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', mt: 0.5, fontSize: 13, color: 'cockpit.tx3' }}>
                <CategoryTag wrap categoryId={r.category_id} name={r.category} sx={{ px: 0.75, minHeight: 22, fontSize: 12.5 }} />
                <span>{num(r.txn_count)} times · {lo === hi ? `${amount(lo)} €` : `${amount(lo)}–${amount(hi)} €`} · last {formatDayMonth(r.last_seen)}</span>
                <Box component="span" sx={{ color: 'cockpit.tx2' }}>{accountNames(r.account_ids)}</Box>
              </Stack>
            </Box>
            <Stack direction="row" sx={{ gap: 1, flex: { xs: '1 1 100%', sm: 'none' } }}>
              <Button variant="contained" disabled={busy != null} onClick={() => act(r, true)} sx={{ flex: { xs: 1, sm: 'none' } }}>Create rule</Button>
              <Button variant="outlined" disabled={busy != null} onClick={() => act(r, false)} sx={{ flex: { xs: 1, sm: 'none' } }}>Dismiss</Button>
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}

-- 014: the review queue says which account(s) each description was seen on.
--
-- Review › Uncategorised groups transactions by description; the list showed no
-- account, unlike every other transaction view. account_ids lists the accounts
-- of the group's transactions (usually one). Appended as the last column so the
-- view can be replaced in place.
-- Idempotent: safe to run again.

create or replace view public.v_review_queue with (security_invoker = true) as
select
  description_norm,
  min(description) as sample_description,
  count(*) as txn_count,
  count(*) filter (where direction = 'debit') as debit_count,
  count(*) filter (where direction = 'credit') as credit_count,
  coalesce(sum(amount) filter (where direction = 'debit'), 0) as total_out,
  coalesce(sum(amount) filter (where direction = 'credit'), 0) as total_in,
  sum(signed_amount) as net_amount,
  min(posting_date) as first_seen,
  max(posting_date) as last_seen,
  array_agg(distinct account_id order by account_id) as account_ids
from public.transactions t
where category_id is null
  and amount > coalesce((select sum(s.amount) from public.transaction_splits s where s.txn_id = t.id), 0)
group by description_norm;

grant select on public.v_review_queue to authenticated;

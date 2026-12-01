-- 012: pair moves between your own accounts even when neither side has a category.
--
-- fin_match_transfers only completed a pair when one side was already a transfer
-- (by a rule or by hand). Bank alerts for a move between two of your accounts often
-- arrive as generic texts no rule knows ("ΜΕΤΑΦΟΡΑ ΣΕ ΛΟΓΑΡΙΑΣΜΟ -" out,
-- "ΔΙΑΦΟΡΕΣ ΕΙΣΠΡΑΞΕΙΣ -" in), so both stayed uncategorised. Now two uncategorised
-- transactions on different accounts, one out and one in, for the same amount,
-- are filed as "Own-account transfer" when they are clearly one move: both timed
-- and within 15 minutes, or (statements, no time) on the same day with one side a
-- transfer. Only one-to-one matches are taken.
-- Idempotent: safe to run again.

create or replace function public.fin_match_transfers()
returns integer language plpgsql set search_path = public, pg_temp as $function$
declare
  v_n int;
  v_m int;
  v_own smallint := (select id from categories where name = 'Own-account transfer' and kind = 'transfer' limit 1);
begin
  -- 1. One side is a transfer already: the other side takes its category.
  with t as (
    select x.id, x.account_id, x.direction, x.amount, x.category_id, c.kind,
           coalesce(x.value_date, x.posting_date) as d
    from transactions x
    left join categories c on c.id = x.category_id
  ),
  open_transfer as (
    select y.* from t y
    where y.kind = 'transfer'
      and not exists (select 1 from t z
                      where z.kind = 'transfer' and z.account_id <> y.account_id and z.direction <> y.direction
                        and z.amount = y.amount and abs(z.d - y.d) <= 3)
  ),
  candidate as (
    select x.id, y.id as transfer_id, y.category_id
    from t x
    join open_transfer y on y.account_id <> x.account_id and y.direction <> x.direction
                        and y.amount = x.amount and abs(y.d - x.d) <= 3
    join transactions tx on tx.id = x.id
    where x.category_id is null and tx.category_source is distinct from 'manual'
  ),
  unique_pair as (
    select c.* from candidate c
    where (select count(*) from candidate c2 where c2.id = c.id) = 1
      and (select count(*) from candidate c2 where c2.transfer_id = c.transfer_id) = 1
  )
  update transactions tx set
    category_id = p.category_id, category_source = 'rule', rule_id = null,
    txn_type = case when tx.txn_type = 'other' then 'transfer' else tx.txn_type end,
    updated_at = now()
  from unique_pair p
  where tx.id = p.id;
  get diagnostics v_n = row_count;

  -- 2. Neither side has a category, but the two clearly are one move.
  if v_own is null then return v_n; end if;
  with u as (
    select x.id, x.account_id, x.direction, x.amount, x.txn_at, x.txn_type,
           coalesce(x.value_date, x.posting_date) as d
    from transactions x
    where x.category_id is null and x.category_source is distinct from 'manual'
  ),
  candidate as (
    select o.id as out_id, i.id as in_id
    from u o
    join u i on i.account_id <> o.account_id and o.direction = 'debit' and i.direction = 'credit' and i.amount = o.amount
    where case
      when o.txn_at is not null and i.txn_at is not null then abs(extract(epoch from (o.txn_at - i.txn_at))) <= 15 * 60
      else o.d = i.d and (o.txn_type = 'transfer' or i.txn_type = 'transfer')
    end
  ),
  unique_pair as (
    select c.* from candidate c
    where (select count(*) from candidate c2 where c2.out_id = c.out_id) = 1
      and (select count(*) from candidate c2 where c2.in_id = c.in_id) = 1
  )
  update transactions tx set
    category_id = v_own, category_source = 'rule', rule_id = null,
    txn_type = case when tx.txn_type = 'other' then 'transfer' else tx.txn_type end,
    updated_at = now()
  from unique_pair p
  where tx.id in (p.out_id, p.in_id);
  get diagnostics v_m = row_count;
  return v_n + v_m;
end $function$;

select public.fin_match_transfers();

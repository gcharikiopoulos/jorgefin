-- 013: rules can be limited to an amount range.
--
-- Some bank texts are generic ("ΑΣΦΑΛΙΣΤΡΑ -" is any insurance premium), so a rule
-- on the text alone would catch the wrong payments. A rule can now carry
-- amount_min / amount_max (either may be empty) and only matches transactions
-- whose amount is in that range. Creating a rule from the app for the same text
-- replaces it with a plain one (no range), as that is what was asked for.
-- First use: the monthly AlphaLife premium, which the bank's alerts describe only
-- as "ΑΣΦΑΛΙΣΤΡΑ -".
-- Idempotent: safe to run again.

alter table public.category_rules add column if not exists amount_min numeric(12,2);
alter table public.category_rules add column if not exists amount_max numeric(12,2);

create or replace function public.fin_apply_rules(p_batch integer DEFAULT NULL::integer)
returns integer language plpgsql as $function$
declare
  v_n int;
begin
  with best as (
    select distinct on (t.id) t.id, r.id as rule_id, r.merchant_id,
           coalesce(r.category_id, m.default_category_id) as category_id, r.txn_type
    from transactions t
    join category_rules r on ((r.match_type = 'exact' and t.description_norm = r.pattern_norm)
                           or (r.match_type = 'prefix' and starts_with(t.description_norm, r.pattern_norm))
                           or (r.match_type = 'contains' and position(r.pattern_norm in t.description_norm) > 0))
                          and (r.amount_min is null or t.amount >= r.amount_min)
                          and (r.amount_max is null or t.amount <= r.amount_max)
    left join merchants m on m.id = r.merchant_id
    where t.category_source is distinct from 'manual' and (p_batch is null or t.batch_id = p_batch)
    order by t.id, r.priority, case r.match_type when 'exact' then 1 when 'prefix' then 2 else 3 end, length(r.pattern_norm) desc
  )
  update transactions t set
    rule_id = b.rule_id,
    merchant_id = coalesce(b.merchant_id, t.merchant_id),
    category_id = coalesce(b.category_id, t.category_id),
    category_source = case when b.category_id is not null then 'rule' else t.category_source end,
    txn_type = coalesce(b.txn_type, t.txn_type),
    updated_at = now()
  from best b
  where b.id = t.id;
  get diagnostics v_n = row_count;
  return v_n + fin_match_transfers() + fin_match_cancellations();
end
$function$;

create or replace function public.fin_categorize(p_pattern text, p_category_id integer, p_merchant_name text DEFAULT NULL::text, p_match_type text DEFAULT 'exact'::text)
returns integer language plpgsql security definer set search_path = public, pg_temp as $function$
declare v_merchant int;
begin
  if not public.fin_is_allowed() then raise exception 'not authorised' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_merchant_name, '')), '') is not null then
    insert into merchants (name, default_category_id) values (btrim(p_merchant_name), p_category_id::smallint)
    on conflict (name) do update set default_category_id = excluded.default_category_id
    returning id into v_merchant;
  end if;
  insert into category_rules (pattern, match_type, merchant_id, category_id, priority, created_by)
  values (p_pattern, p_match_type, v_merchant, p_category_id::smallint, 50, 'user')
  on conflict (pattern_norm, match_type) do update set
    category_id = excluded.category_id,
    merchant_id = coalesce(excluded.merchant_id, category_rules.merchant_id),
    priority = least(category_rules.priority, excluded.priority),
    amount_min = null,
    amount_max = null;
  return fin_apply_rules();
end $function$;

-- The AlphaLife premium: "ΑΣΦΑΛΙΣΤΡΑ -" for about 300 € (300,63–300,67 so far).
insert into public.category_rules (pattern, match_type, category_id, priority, created_by, amount_min, amount_max)
select 'ΑΣΦΑΛΙΣΤΡΑ -', 'exact', c.id, 50, 'user', 295, 305
from public.categories c where c.name = 'AlphaLife Εξέλιξη ΙΙ'
on conflict (pattern_norm, match_type) do update set category_id = excluded.category_id, amount_min = 295, amount_max = 305;

select public.fin_apply_rules();

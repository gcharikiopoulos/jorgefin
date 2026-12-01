-- 015: how up to date each account is, and rules suggested from what you categorise by hand.
--
-- v_account_status: per account, the latest transaction date from each feed (bank
-- alerts, statements, entered by hand). The app shows where each account's data
-- comes from and warns when one has gone quiet (e.g. a statement not uploaded).
--
-- v_rule_suggestions: bank texts you have categorised by hand at least twice, always
-- with the same category, that no rule covers. Accepting one creates the rule
-- (fin_categorize); dismissing one (fin_dismiss_suggestion) hides it for good.
-- The view reads category_rules, which the app cannot read directly, so it runs
-- as its owner and checks fin_is_allowed() itself.
-- Idempotent: safe to run again.

create or replace view public.v_account_status with (security_invoker = true) as
select a.id as account_id, a.name, a.kind,
       max(t.posting_date) as through,
       max(t.posting_date) filter (where t.source in ('account_alert', 'card_alert')) as last_alert,
       max(t.posting_date) filter (where t.source like 'statement%') as last_statement,
       max(t.posting_date) filter (where t.source = 'manual') as last_manual,
       count(t.id) as txn_count
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id, a.name, a.kind;

grant select on public.v_account_status to authenticated;

create table if not exists public.rule_suggestion_dismissals (
  description_norm text primary key,
  dismissed_at timestamptz not null default now()
);
alter table public.rule_suggestion_dismissals enable row level security;

create or replace view public.v_rule_suggestions as
with manual as (
  select t.description_norm, t.category_id, t.account_id, t.amount, t.posting_date, t.description
  from public.transactions t
  where t.category_source = 'manual' and t.category_id is not null
    and not exists (select 1 from public.category_rules r
                    where (r.match_type = 'exact' and t.description_norm = r.pattern_norm)
                       or (r.match_type = 'prefix' and starts_with(t.description_norm, r.pattern_norm))
                       or (r.match_type = 'contains' and position(r.pattern_norm in t.description_norm) > 0))
    and not exists (select 1 from public.rule_suggestion_dismissals d where d.description_norm = t.description_norm)
)
select m.description_norm,
       min(m.description) as sample_description,
       min(m.category_id) as category_id,
       min(c.name) as category,
       count(*) as txn_count,
       min(m.amount) as amount_min,
       max(m.amount) as amount_max,
       max(m.posting_date) as last_seen,
       array_agg(distinct m.account_id order by m.account_id) as account_ids
from manual m
join public.categories c on c.id = m.category_id
where public.fin_is_allowed()
group by m.description_norm
having count(*) >= 2 and count(distinct m.category_id) = 1;

grant select on public.v_rule_suggestions to authenticated;

create or replace function public.fin_dismiss_suggestion(p_description_norm text)
returns void language plpgsql security definer set search_path = public, pg_temp as $function$
begin
  if not public.fin_is_allowed() then raise exception 'not authorised' using errcode = '42501'; end if;
  insert into rule_suggestion_dismissals (description_norm) values (p_description_norm)
  on conflict (description_norm) do nothing;
end $function$;

revoke all on function public.fin_dismiss_suggestion(text) from public;
grant execute on function public.fin_dismiss_suggestion(text) to authenticated;

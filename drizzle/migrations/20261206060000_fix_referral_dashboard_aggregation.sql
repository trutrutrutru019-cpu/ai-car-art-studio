create or replace function public.get_referral_dashboard_for_current_user()
returns table(
  referral_code text,
  referred_user_id uuid,
  username text,
  joined_at timestamptz,
  volume numeric,
  commission numeric,
  status text
)
language sql
security definer
set search_path = public
as $function$
  select
    me.referral_code,
    referred.user_id,
    coalesce(nullif(referred.username, ''), 'Usuário'),
    referred.created_at,
    coalesce((
      select sum(t.amount)
      from public.trades t
      where t.user_id = referred.user_id
        and t.currency = 'ICEBUX'
        and t.status in ('GANHO', 'PERDA', 'EMPATE')
    ), 0),
    coalesce((
      select sum(r.amount)
      from public.referral_rewards r
      where r.referrer_id = me.user_id
        and r.referred_id = referred.user_id
    ), 0),
    case when exists (
      select 1
      from public.trades t
      where t.user_id = referred.user_id
        and t.currency = 'ICEBUX'
        and t.status in ('GANHO', 'PERDA', 'EMPATE')
    ) then 'ATIVO' else 'CADASTRADO' end
  from public.profiles me
  left join public.profiles referred
    on me.referral_code is not null
   and lower(referred.referred_by) = lower(me.referral_code)
   and referred.user_id <> me.user_id
  where me.user_id = auth.uid()
  order by referred.created_at desc nulls last
  limit 200;
$function$;

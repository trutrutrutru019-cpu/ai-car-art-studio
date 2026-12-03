-- AI Car Art Studio / trading
-- Schema independente do Lovable para um projeto Supabase próprio.
-- Execute no SQL Editor do projeto Supabase novo.
-- A autenticação (auth.users) é fornecida pelo Supabase Auth.

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tipos base
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

-- user_roles precisa existir antes de has_role ser compilada.
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- -----------------------------------------------------------------------------
-- Tipos e funções de segurança
-- -----------------------------------------------------------------------------

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

revoke all on function public.has_role(uuid, public.app_role) from public;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Perfis
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null default '',
  roblox_username text not null default '',
  bio text not null default '',
  avatar_color text not null default '#38BDF8',
  referral_code text,
  referred_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
drop policy if exists "profiles_owner_select" on public.profiles;
drop policy if exists "profiles_owner_insert" on public.profiles;
drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_select" on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "profiles_owner_insert" on public.profiles for insert to authenticated
  with check (user_id = auth.uid());
create policy "profiles_owner_update" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- Funções de usuário e carteira
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
drop policy if exists "user_roles_owner_select" on public.user_roles;
create policy "user_roles_owner_select" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  icebux numeric(14,2) not null default 0 check (icebux >= 0),
  fakebux numeric(14,2) not null default 0 check (fakebux >= 0),
  updated_at timestamptz not null default now(),
  fakebux_last_grant_date date
);

alter table public.wallets enable row level security;
revoke all on public.wallets from anon;
grant select on public.wallets to authenticated;
grant all on public.wallets to service_role;
drop policy if exists "wallets_owner_select" on public.wallets;
create policy "wallets_owner_select" on public.wallets for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
-- Não há INSERT/UPDATE para usuários autenticados: saldo só muda no servidor.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (user_id, username, roblox_username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'roblox_username', ''),
    coalesce(new.raw_user_meta_data ->> 'roblox_username', '')
  ) on conflict (user_id) do nothing;
  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict (user_id, role) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Depósitos e saques: o usuário cria pedido; somente servidor/admin altera estado.
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('DEPOSIT', 'WITHDRAW')),
  amount numeric(14,2) not null check (amount > 0 and amount <= 10000),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  roblox_username text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

alter table public.transactions enable row level security;
revoke all on public.transactions from anon;
grant select, insert on public.transactions to authenticated;
grant all on public.transactions to service_role;
drop policy if exists "transactions_owner_select" on public.transactions;
drop policy if exists "transactions_owner_insert" on public.transactions;
drop policy if exists "transactions_admin_update" on public.transactions;
create policy "transactions_owner_select" on public.transactions for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "transactions_owner_insert" on public.transactions for insert to authenticated
  with check (user_id = auth.uid() and status = 'PENDING');
create policy "transactions_admin_update" on public.transactions for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create index if not exists transactions_user_idx on public.transactions (user_id, created_at desc);
create index if not exists transactions_status_idx on public.transactions (status, created_at desc);

-- -----------------------------------------------------------------------------
-- Rodadas. A aplicação usa service_role no servidor para abrir/liquidar.
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol in ('BTC/USDT','ETH/USDT','SOL/USDT','BNB/USDT','XRP/USDT','DOGE/USDT','ADA/USDT','AVAX/USDT','LINK/USDT','LTC/USDT')),
  side text not null check (side in ('CALL', 'PUT')),
  amount numeric(14,2) not null check (amount > 0 and amount <= 10000),
  payout_rate numeric(6,4) not null default 0.88 check (payout_rate >= 0 and payout_rate <= 1),
  entry_price numeric(20,8) not null check (entry_price > 0),
  exit_price numeric(20,8),
  status text not null default 'OPEN' check (status in ('OPEN', 'GANHO', 'PERDA', 'EMPATE')),
  profit numeric(14,2) not null default 0,
  currency text not null default 'ICEBUX' check (currency in ('ICEBUX', 'FAKEBUX')),
  opened_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  price_source text not null default 'binance',
  settlement_hash text not null default '',
  created_at timestamptz not null default now()
);

alter table public.trades enable row level security;
revoke all on public.trades from anon;
grant select on public.trades to authenticated;
grant all on public.trades to service_role;
drop policy if exists "trades_owner_select" on public.trades;
create policy "trades_owner_select" on public.trades for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
-- Sem insert/update/delete para o cliente. A autoridade é o servidor.
create index if not exists trades_user_idx on public.trades (user_id, created_at desc);
create index if not exists trades_open_idx on public.trades (status, expires_at);

create or replace function public.set_trade_settlement_hash()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.settlement_hash := encode(
    digest(
      (new.id::text || '|' || new.symbol || '|' || new.side || '|' ||
       new.entry_price::text || '|' || new.expires_at::text || '|' ||
       new.amount::text || '|' || new.currency)::bytea,
      'sha256'
    ), 'hex'
  );
  return new;
end;
$$;

drop trigger if exists trades_settlement_hash on public.trades;
create trigger trades_settlement_hash before insert on public.trades
for each row execute function public.set_trade_settlement_hash();

-- Atualização automática de updated_at.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();
drop trigger if exists wallets_touch_updated_at on public.wallets;
create trigger wallets_touch_updated_at before update on public.wallets
for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Verificação rápida pós-instalação (deve retornar 5 tabelas).
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('profiles','user_roles','wallets','transactions','trades')
order by table_name;

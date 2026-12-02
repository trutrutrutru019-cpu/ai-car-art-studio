-- ============================================================
-- IceOption: estrutura principal do banco de dados
-- ============================================================

-- ---------- 1. Cargos ----------
create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

create policy "user_roles: a pessoa ve os proprios cargos"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

-- ---------- 2. Perfis ----------
create table public.profiles (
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

grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

alter table public.profiles enable row level security;

create policy "profiles: visiveis para quem esta logado"
  on public.profiles for select to authenticated
  using (true);

create policy "profiles: criacao pelo dono"
  on public.profiles for insert to authenticated
  with check (user_id = auth.uid());

create policy "profiles: edicao pelo dono"
  on public.profiles for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------- 3. Carteira ----------
create table public.wallets (
  user_id uuid primary key,
  icebux numeric(14,2) not null default 1000 check (icebux >= 0),
  fakebux numeric(14,2) not null default 100 check (fakebux >= 0),
  updated_at timestamptz not null default now()
);

grant select on public.wallets to authenticated;
grant all on public.wallets to service_role;

alter table public.wallets enable row level security;

create policy "wallets: o dono ve a propria carteira"
  on public.wallets for select to authenticated
  using (user_id = auth.uid());

create policy "wallets: administrador ve todas"
  on public.wallets for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- ---------- 4. Transacoes (deposito / saque) ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  type text not null check (type in ('DEPOSIT', 'WITHDRAW')),
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  roblox_username text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);

grant select, insert, update on public.transactions to authenticated;
grant all on public.transactions to service_role;

alter table public.transactions enable row level security;

create policy "transactions: o dono ve os proprios pedidos"
  on public.transactions for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "transactions: o dono abre um pedido pendente"
  on public.transactions for insert to authenticated
  with check (user_id = auth.uid() and status = 'PENDING');

create policy "transactions: so administrador revisa"
  on public.transactions for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create index transactions_user_idx on public.transactions (user_id, created_at desc);
create index transactions_status_idx on public.transactions (status, created_at desc);

-- ---------- 5. Rodadas ----------
create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  symbol text not null,
  side text not null check (side in ('CALL', 'PUT')),
  amount numeric(14,2) not null check (amount > 0),
  payout_rate numeric(6,4) not null default 0.88,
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

grant select, insert on public.trades to authenticated;
grant all on public.trades to service_role;

alter table public.trades enable row level security;

create policy "trades: o dono ve as proprias rodadas"
  on public.trades for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "trades: o dono abre uma rodada"
  on public.trades for insert to authenticated
  with check (user_id = auth.uid() and status = 'OPEN');

create index trades_user_idx on public.trades (user_id, created_at desc);
create index trades_open_idx on public.trades (status, expires_at);

-- O codigo de verificacao trava os parametros da rodada no momento em que ela nasce.
create or replace function public.set_trade_settlement_hash()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.settlement_hash := encode(
    sha256(
      (new.id::text || '|' || new.symbol || '|' || new.side || '|' ||
       new.entry_price::text || '|' || new.expires_at::text || '|' ||
       new.amount::text || '|' || new.currency)::bytea
    ),
    'hex'
  );
  return new;
end;
$$;

create trigger trades_settlement_hash
  before insert on public.trades
  for each row execute function public.set_trade_settlement_hash();

-- Execute este patch no SQL Editor do projeto ai-car-art-studio novo.
-- Ele remove qualquer ICEBUX inicial e habilita 100 FAKEBUX por dia.

alter table public.wallets
  add column if not exists fakebux_last_grant_date date;

alter table public.wallets
  alter column icebux set default 0,
  alter column fakebux set default 0;

-- Zera carteiras criadas pelo schema anterior.
update public.wallets
set icebux = 0,
    fakebux = 0,
    fakebux_last_grant_date = null,
    updated_at = now();

-- Confirmação: deve retornar 0 ICEBUX e data nula por carteira.
select user_id, icebux, fakebux, fakebux_last_grant_date
from public.wallets
limit 100;

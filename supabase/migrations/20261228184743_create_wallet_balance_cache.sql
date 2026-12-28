create table if not exists public.wallet_balance_cache (
  cache_key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint wallet_balance_cache_key_length check (char_length(cache_key) between 1 and 256)
);

create index if not exists wallet_balance_cache_expiry_idx
  on public.wallet_balance_cache (expires_at);

alter table public.wallet_balance_cache enable row level security;

revoke all on table public.wallet_balance_cache from anon, authenticated;
grant all on table public.wallet_balance_cache to service_role;

comment on table public.wallet_balance_cache is
  'Short-lived cache of public blockchain balance snapshots and fiat FX rates. Accessible only to trusted server-side Edge Functions.';

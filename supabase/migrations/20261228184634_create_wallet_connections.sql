create table if not exists public.wallet_connections (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null references public.telegram_profiles(telegram_id) on delete cascade,
  wallet_group_id uuid not null default gen_random_uuid(),
  chain text not null check (chain in (
    'bitcoin','ethereum','bsc','tron','solana','ton',
    'polygon','arbitrum','base','avalanche'
  )),
  address text not null,
  wallet_label text,
  provider_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallet_connections_address_unique unique (telegram_id, chain, address),
  constraint wallet_connections_label_length check (wallet_label is null or char_length(wallet_label) <= 64),
  constraint wallet_connections_provider_length check (provider_name is null or char_length(provider_name) <= 64)
);

create index if not exists wallet_connections_user_created_idx
  on public.wallet_connections (telegram_id, created_at);

create index if not exists wallet_connections_group_idx
  on public.wallet_connections (telegram_id, wallet_group_id);

alter table public.wallet_connections enable row level security;

revoke all on table public.wallet_connections from anon, authenticated;
grant all on table public.wallet_connections to service_role;

comment on table public.wallet_connections is
  'Public blockchain wallet addresses explicitly saved by a Telegram user for read-only Finder portfolio tracking. Private keys and seed phrases are never stored. All access is through Telegram initData-verified Edge Functions.';

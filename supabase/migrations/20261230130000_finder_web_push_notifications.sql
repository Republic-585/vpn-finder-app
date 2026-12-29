create table if not exists public.web_push_link_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  telegram_id bigint references public.telegram_profiles(telegram_id) on delete cascade,
  claimed_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists web_push_link_tokens_expires_at_idx
  on public.web_push_link_tokens (expires_at);

create table if not exists public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null references public.telegram_profiles(telegram_id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  manage_token_hash text not null unique check (manage_token_hash ~ '^[0-9a-f]{64}$'),
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index if not exists web_push_subscriptions_telegram_id_idx
  on public.web_push_subscriptions (telegram_id);

create table if not exists public.web_push_vapid_keys (
  id boolean primary key default true check (id = true),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);

alter table public.web_push_link_tokens enable row level security;
alter table public.web_push_subscriptions enable row level security;
alter table public.web_push_vapid_keys enable row level security;

revoke all on table public.web_push_link_tokens from anon, authenticated;
revoke all on table public.web_push_subscriptions from anon, authenticated;
revoke all on table public.web_push_vapid_keys from anon, authenticated;

grant all on table public.web_push_link_tokens to service_role;
grant all on table public.web_push_subscriptions to service_role;
grant all on table public.web_push_vapid_keys to service_role;
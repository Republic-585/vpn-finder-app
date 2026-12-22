-- Server-side favorite ledger.
-- The client keeps its responsive local cache; this table is the trusted
-- account-level source for analytics and future cross-device synchronization.

create table if not exists public.user_service_favorites (
  telegram_id bigint not null,
  service_id text not null references public.vpn_services(id) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (telegram_id, service_id),
  constraint user_service_favorites_telegram_id_check check (telegram_id > 0)
);

create index if not exists user_service_favorites_service_updated_idx
  on public.user_service_favorites (service_id, updated_at desc);

alter table public.user_service_favorites enable row level security;
revoke all on public.user_service_favorites from anon, authenticated;

comment on table public.user_service_favorites is
  'Server-validated favorite state keyed by Telegram account and catalog service. Writes are performed only by trusted Edge Functions.';

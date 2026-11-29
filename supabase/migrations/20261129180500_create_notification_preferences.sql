create table if not exists public.notification_preferences (
  telegram_id bigint primary key references public.telegram_profiles(telegram_id) on delete cascade,
  support_replies_enabled boolean not null default true,
  news_enabled boolean not null default false,
  important_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from anon, authenticated;
grant all on table public.notification_preferences to service_role;

comment on table public.notification_preferences is
  'Telegram notification preferences. Read and written only by server-side Edge Functions after Telegram initData verification.';

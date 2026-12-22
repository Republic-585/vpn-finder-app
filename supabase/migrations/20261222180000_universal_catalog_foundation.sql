-- Universal catalog foundation.
-- Keep vpn_services as the canonical service table so all existing foreign keys,
-- ratings, partner records, analytics and affiliate attribution remain intact.

create table if not exists public.catalog_categories (
  slug text primary key,
  name_ru text not null,
  name_en text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint catalog_categories_slug_check check (slug ~ '^[a-z0-9][a-z0-9_-]{0,47}$')
);

create table if not exists public.catalog_service_types (
  slug text primary key,
  name_ru text not null,
  name_en text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint catalog_service_types_slug_check check (slug ~ '^[a-z0-9][a-z0-9_-]{0,47}$')
);

insert into public.catalog_categories (slug, name_ru, name_en, sort_order)
values
  ('vpn', 'VPN', 'VPN', 10),
  ('ai', 'ИИ', 'AI', 20),
  ('tools', 'Инструменты', 'Tools', 30),
  ('media', 'Медиа', 'Media', 40),
  ('finance', 'Финансы', 'Finance', 50),
  ('learning', 'Обучение', 'Learning', 60),
  ('shopping', 'Покупки', 'Shopping', 70),
  ('games', 'Игры', 'Games', 80)
on conflict (slug) do update
set name_ru = excluded.name_ru,
    name_en = excluded.name_en,
    sort_order = excluded.sort_order;

insert into public.catalog_service_types (slug, name_ru, name_en, sort_order)
values
  ('bot', 'Бот', 'Bot', 10),
  ('channel', 'Канал', 'Channel', 20),
  ('app', 'Приложение', 'App', 30),
  ('website', 'Сайт', 'Website', 40),
  ('other', 'Другое', 'Other', 90)
on conflict (slug) do update
set name_ru = excluded.name_ru,
    name_en = excluded.name_en,
    sort_order = excluded.sort_order;

alter table public.vpn_services
  add column if not exists category_slug text not null default 'vpn',
  add column if not exists type_slug text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'vpn_services_category_slug_fkey'
      and conrelid = 'public.vpn_services'::regclass
  ) then
    alter table public.vpn_services
      add constraint vpn_services_category_slug_fkey
      foreign key (category_slug) references public.catalog_categories(slug)
      on update cascade on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'vpn_services_type_slug_fkey'
      and conrelid = 'public.vpn_services'::regclass
  ) then
    alter table public.vpn_services
      add constraint vpn_services_type_slug_fkey
      foreign key (type_slug) references public.catalog_service_types(slug)
      on update cascade on delete restrict;
  end if;
end $$;

-- Telegram bot usernames must end in "bot". Other Telegram destinations
-- are classified as channels; missing destinations remain unclassified.
update public.vpn_services
set type_slug = case
  when bot_url is null or btrim(bot_url) = '' then null
  when regexp_replace(
    split_part(regexp_replace(bot_url, '^https?://t\\.me/', '', 'i'), '/', 1),
    '[^A-Za-z0-9_].*$',
    ''
  ) ~* 'bot$' then 'bot'
  else 'channel'
end
where type_slug is null;

create index if not exists vpn_services_category_status_idx
  on public.vpn_services (category_slug, status, sort_order);

create index if not exists vpn_services_type_status_idx
  on public.vpn_services (type_slug, status, sort_order)
  where type_slug is not null;

alter table public.catalog_categories enable row level security;
alter table public.catalog_service_types enable row level security;

drop policy if exists catalog_categories_public_read on public.catalog_categories;
create policy catalog_categories_public_read
  on public.catalog_categories
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists catalog_service_types_public_read on public.catalog_service_types;
create policy catalog_service_types_public_read
  on public.catalog_service_types
  for select to anon, authenticated
  using (is_active = true);

revoke all on public.catalog_categories from anon, authenticated;
revoke all on public.catalog_service_types from anon, authenticated;
grant select on public.catalog_categories to anon, authenticated;
grant select on public.catalog_service_types to anon, authenticated;

comment on table public.catalog_categories is
  'Controlled taxonomy for the universal VPN Finder service catalog.';
comment on table public.catalog_service_types is
  'Independent service format taxonomy: bot, channel, app, website and other.';
comment on column public.vpn_services.category_slug is
  'Primary catalog category. Independent from the service format.';
comment on column public.vpn_services.type_slug is
  'Primary service format. NULL means not yet classified; independent from category.';

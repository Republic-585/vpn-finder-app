-- Correct the initial Telegram format backfill using Telegram bot username rules.
update public.vpn_services
set type_slug = case
  when bot_url is null or btrim(bot_url) = '' then null
  when bot_url ~* 'bot(/|$)' then 'bot'
  else 'channel'
end
where category_slug = 'vpn';
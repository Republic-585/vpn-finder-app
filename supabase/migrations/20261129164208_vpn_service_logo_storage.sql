-- Public read-only bucket for VPN service logos. Uploads are performed by the
-- Telegram-authenticated partner-portal Edge Function using server credentials.
-- No client-side INSERT/UPDATE/DELETE policies are created.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vpn-service-logos', 'vpn-service-logos', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/png','image/jpeg','image/webp'];

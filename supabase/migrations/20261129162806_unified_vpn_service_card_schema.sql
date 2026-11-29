-- Unified service-card schema and admin-controlled affiliate publication.
-- Existing referral URLs are preserved; new draft services may omit one until admin publication.
alter table public.vpn_services
  alter column referral_url drop not null;

alter table public.vpn_services
  add column if not exists website_url text;

comment on column public.vpn_services.website_url is
  'Official public website supplied by the service owner; separate from the admin-managed affiliate referral URL.';

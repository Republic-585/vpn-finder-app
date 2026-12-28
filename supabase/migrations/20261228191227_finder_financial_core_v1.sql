-- Finder Financial Core v1. Multi-currency, append-only double-entry foundation.
create table public.financial_accounts (
 id uuid primary key default gen_random_uuid(),
 account_type text not null check (account_type in ('user_available','user_reserved','partner_pending','partner_available','platform_clearing','provider_clearing','platform_revenue','provider_fees','refunds_payable')),
 owner_telegram_id bigint references public.telegram_profiles(telegram_id) on delete restrict,
 partner_id uuid references public.partners(id) on delete restrict,
 system_key text,
 currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 status text not null default 'active' check (status in ('active','frozen','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint financial_accounts_owner_shape check (
  (account_type in ('user_available','user_reserved') and owner_telegram_id is not null and partner_id is null and system_key is null)
  or (account_type in ('partner_pending','partner_available') and owner_telegram_id is null and partner_id is not null and system_key is null)
  or (account_type in ('platform_clearing','provider_clearing','platform_revenue','provider_fees','refunds_payable') and owner_telegram_id is null and partner_id is null and system_key is not null)
 ),
 constraint financial_accounts_system_key_length check (system_key is null or char_length(system_key) between 1 and 80)
);
create unique index financial_accounts_user_currency_uq on public.financial_accounts(owner_telegram_id,account_type,currency) where owner_telegram_id is not null;
create unique index financial_accounts_partner_currency_uq on public.financial_accounts(partner_id,account_type,currency) where partner_id is not null;
create unique index financial_accounts_system_currency_uq on public.financial_accounts(system_key,currency) where system_key is not null;
create index financial_accounts_owner_idx on public.financial_accounts(owner_telegram_id,created_at desc);
create index financial_accounts_partner_idx on public.financial_accounts(partner_id,created_at desc);

create table public.financial_transactions (
 id uuid primary key default gen_random_uuid(),
 transaction_type text not null check (transaction_type in ('wallet_topup','service_payment','service_refund','partner_accrual','partner_payout','provider_settlement','fee','adjustment','reversal')),
 status text not null default 'draft' check (status in ('draft','pending','posted','void','reversed')),
 idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 180),
 reference_type text, reference_id text, external_reference text, description text,
 metadata jsonb not null default '{}'::jsonb,
 created_by_telegram_id bigint references public.telegram_profiles(telegram_id) on delete restrict,
 created_at timestamptz not null default now(), posted_at timestamptz,
 reversed_by_transaction_id uuid references public.financial_transactions(id) on delete restrict,
 constraint financial_transactions_posted_at_consistency check ((status in ('posted','reversed') and posted_at is not null) or status not in ('posted','reversed')),
 constraint financial_transactions_reference_type_length check (reference_type is null or char_length(reference_type)<=64),
 constraint financial_transactions_reference_id_length check (reference_id is null or char_length(reference_id)<=180),
 constraint financial_transactions_external_reference_length check (external_reference is null or char_length(external_reference)<=180)
);
create index financial_transactions_reference_idx on public.financial_transactions(reference_type,reference_id);
create index financial_transactions_created_idx on public.financial_transactions(created_at desc);

create table public.financial_ledger_entries (
 id uuid primary key default gen_random_uuid(),
 transaction_id uuid not null references public.financial_transactions(id) on delete restrict,
 account_id uuid not null references public.financial_accounts(id) on delete restrict,
 side text not null check (side in ('debit','credit')),
 amount numeric(38,18) not null check (amount>0),
 currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 description text, created_at timestamptz not null default now(),
 constraint financial_ledger_entry_description_length check (description is null or char_length(description)<=240)
);
create index financial_ledger_entries_transaction_idx on public.financial_ledger_entries(transaction_id);
create index financial_ledger_entries_account_idx on public.financial_ledger_entries(account_id,created_at desc);

create or replace function public.financial_assert_transaction_balanced()
returns trigger language plpgsql security invoker set search_path=''
as $$
declare target_transaction_id uuid; target_status text; entry_count bigint;
begin
 target_transaction_id:=coalesce(new.transaction_id,old.transaction_id);
 select status into target_status from public.financial_transactions where id=target_transaction_id;
 if target_status in ('posted','reversed') then
  select count(*) into entry_count from public.financial_ledger_entries where transaction_id=target_transaction_id;
  if entry_count<2 then raise exception 'Posted financial transaction % must contain at least two ledger entries',target_transaction_id; end if;
  if exists(select currency from public.financial_ledger_entries where transaction_id=target_transaction_id group by currency
    having sum(case when side='debit' then amount else 0 end)<>sum(case when side='credit' then amount else 0 end)) then
    raise exception 'Posted financial transaction % is not balanced per currency',target_transaction_id;
  end if;
 end if;
 return null;
end; $$;
create constraint trigger financial_ledger_entries_balance_check after insert or update or delete on public.financial_ledger_entries
deferrable initially deferred for each row execute function public.financial_assert_transaction_balanced();
create constraint trigger financial_transactions_balance_check after insert or update of status on public.financial_transactions
deferrable initially deferred for each row execute function public.financial_assert_transaction_balanced();

create or replace function public.financial_validate_entry_account_currency()
returns trigger language plpgsql security invoker set search_path=''
as $$
declare account_currency text;
begin
 select currency into account_currency from public.financial_accounts where id=new.account_id;
 if account_currency is null or account_currency<>new.currency then raise exception 'Ledger entry currency must match its account currency'; end if;
 return new;
end; $$;
create trigger financial_ledger_entry_currency_check before insert or update on public.financial_ledger_entries
for each row execute function public.financial_validate_entry_account_currency();

create or replace function public.financial_prevent_ledger_mutation()
returns trigger language plpgsql security invoker set search_path=''
as $$ begin raise exception 'Financial ledger entries are immutable; create a compensating transaction'; end; $$;
create trigger financial_ledger_entries_immutable before update or delete on public.financial_ledger_entries
for each row execute function public.financial_prevent_ledger_mutation();

create or replace function public.financial_prevent_posted_transaction_mutation()
returns trigger language plpgsql security invoker set search_path=''
as $$
begin
 if old.status in ('posted','reversed') then raise exception 'Posted financial transactions are immutable; create a reversal transaction'; end if;
 if tg_op='DELETE' then raise exception 'Financial transactions cannot be deleted'; end if;
 return new;
end; $$;
create trigger financial_transactions_immutable before update or delete on public.financial_transactions
for each row execute function public.financial_prevent_posted_transaction_mutation();

create table public.payment_intents (
 id uuid primary key default gen_random_uuid(),
 telegram_id bigint not null references public.telegram_profiles(telegram_id) on delete restrict,
 purpose text not null check (purpose in ('wallet_topup','service_listing','service_renewal','service_purchase')),
 amount numeric(38,18) not null check (amount>0),
 currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 selected_source text check (selected_source in ('finder_balance','telegram_stars','ton_wallet','tron_wallet','external_provider')),
 status text not null default 'created' check (status in ('created','awaiting_payment','processing','paid','expired','cancelled','failed','refunded','review_required')),
 idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 180),
 reference_type text, reference_id text, expires_at timestamptz, paid_at timestamptz,
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint payment_intents_reference_type_length check (reference_type is null or char_length(reference_type)<=64),
 constraint payment_intents_reference_id_length check (reference_id is null or char_length(reference_id)<=180)
);
create index payment_intents_user_idx on public.payment_intents(telegram_id,created_at desc);
create index payment_intents_status_idx on public.payment_intents(status,created_at);

create table public.payment_provider_transactions (
 id uuid primary key default gen_random_uuid(),
 payment_intent_id uuid not null references public.payment_intents(id) on delete restrict,
 provider_code text not null check (provider_code ~ '^[a-z0-9_-]{2,48}$'),
 provider_payment_id text, attempt_number integer not null default 1 check (attempt_number>0),
 status text not null default 'created' check (status in ('created','pending','confirmed','failed','cancelled','expired','refunded','review_required')),
 amount numeric(38,18) not null check (amount>0), currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 provider_fee numeric(38,18) check (provider_fee is null or provider_fee>=0),
 provider_status text, provider_payload jsonb not null default '{}'::jsonb,
 confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(payment_intent_id,provider_code,attempt_number)
);
create unique index payment_provider_transactions_external_uq on public.payment_provider_transactions(provider_code,provider_payment_id) where provider_payment_id is not null;
create index payment_provider_transactions_intent_idx on public.payment_provider_transactions(payment_intent_id,created_at desc);

create table public.payment_provider_events (
 id uuid primary key default gen_random_uuid(),
 provider_code text not null check (provider_code ~ '^[a-z0-9_-]{2,48}$'),
 provider_event_id text not null check (char_length(provider_event_id) between 1 and 220),
 event_type text not null check (char_length(event_type) between 1 and 120),
 processing_status text not null default 'received' check (processing_status in ('received','processing','processed','failed','ignored')),
 payload jsonb not null default '{}'::jsonb, received_at timestamptz not null default now(), processed_at timestamptz, processing_error text,
 unique(provider_code,provider_event_id)
);
create index payment_provider_events_status_idx on public.payment_provider_events(processing_status,received_at);

create table public.financial_refunds (
 id uuid primary key default gen_random_uuid(),
 payment_provider_transaction_id uuid not null references public.payment_provider_transactions(id) on delete restrict,
 amount numeric(38,18) not null check (amount>0), currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 status text not null default 'requested' check (status in ('requested','processing','succeeded','failed','cancelled','manual_review')),
 provider_refund_id text, reason text,
 idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 180),
 requested_by_telegram_id bigint references public.telegram_profiles(telegram_id) on delete restrict,
 processed_at timestamptz, created_at timestamptz not null default now(),
 constraint financial_refunds_provider_id_length check (provider_refund_id is null or char_length(provider_refund_id)<=220)
);
create unique index financial_refunds_provider_external_uq on public.financial_refunds(payment_provider_transaction_id,provider_refund_id) where provider_refund_id is not null;

create table public.partner_accruals (
 id uuid primary key default gen_random_uuid(),
 partner_id uuid not null references public.partners(id) on delete restrict,
 source_financial_transaction_id uuid not null references public.financial_transactions(id) on delete restrict,
 amount numeric(38,18) not null check (amount>0), currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 status text not null default 'pending' check (status in ('pending','available','paid','reversed','on_hold')),
 eligible_at timestamptz, available_at timestamptz, paid_at timestamptz, created_at timestamptz not null default now(),
 unique(partner_id,source_financial_transaction_id)
);
create index partner_accruals_partner_idx on public.partner_accruals(partner_id,status,created_at desc);

create table public.partner_payout_requests (
 id uuid primary key default gen_random_uuid(),
 partner_id uuid not null references public.partners(id) on delete restrict,
 requested_by_telegram_id bigint not null references public.telegram_profiles(telegram_id) on delete restrict,
 amount numeric(38,18) not null check (amount>0), currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 payout_method text not null check (payout_method in ('bank_transfer','crypto','provider_managed')),
 destination_token_ref text,
 status text not null default 'requested' check (status in ('requested','approved','processing','paid','rejected','cancelled','failed','review_required')),
 idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 180),
 provider_payout_id text, admin_note text, requested_at timestamptz not null default now(), processed_at timestamptz,
 constraint partner_payout_destination_ref_length check (destination_token_ref is null or char_length(destination_token_ref)<=220)
);
create index partner_payout_requests_partner_idx on public.partner_payout_requests(partner_id,status,requested_at desc);

create table public.financial_exchange_rates (
 id uuid primary key default gen_random_uuid(),
 base_currency text not null check (base_currency ~ '^[A-Z0-9_]{2,12}$'),
 quote_currency text not null check (quote_currency ~ '^[A-Z0-9_]{2,12}$'),
 rate numeric(38,18) not null check (rate>0), provider text not null, observed_at timestamptz not null, created_at timestamptz not null default now(),
 check (base_currency<>quote_currency)
);
create index financial_exchange_rates_pair_time_idx on public.financial_exchange_rates(base_currency,quote_currency,observed_at desc);

create view public.financial_account_balances with (security_invoker=true) as
select a.id as account_id,a.account_type,a.owner_telegram_id,a.partner_id,a.currency,a.status,
 coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)::numeric(38,18) as debit_total,
 coalesce(sum(case when e.side='credit' then e.amount else 0 end),0)::numeric(38,18) as credit_total,
 (coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)-coalesce(sum(case when e.side='credit' then e.amount else 0 end),0))::numeric(38,18) as debit_minus_credit
from public.financial_accounts a left join public.financial_ledger_entries e on e.account_id=a.id
group by a.id,a.account_type,a.owner_telegram_id,a.partner_id,a.currency,a.status;

alter table public.financial_accounts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.financial_ledger_entries enable row level security;
alter table public.payment_intents enable row level security;
alter table public.payment_provider_transactions enable row level security;
alter table public.payment_provider_events enable row level security;
alter table public.financial_refunds enable row level security;
alter table public.partner_accruals enable row level security;
alter table public.partner_payout_requests enable row level security;
alter table public.financial_exchange_rates enable row level security;
revoke all on table public.financial_accounts,public.financial_transactions,public.financial_ledger_entries,public.payment_intents,public.payment_provider_transactions,public.payment_provider_events,public.financial_refunds,public.partner_accruals,public.partner_payout_requests,public.financial_exchange_rates,public.financial_account_balances from anon,authenticated;
grant all on table public.financial_accounts,public.financial_transactions,public.financial_ledger_entries,public.payment_intents,public.payment_provider_transactions,public.payment_provider_events,public.financial_refunds,public.partner_accruals,public.partner_payout_requests,public.financial_exchange_rates to service_role;
grant select on table public.financial_account_balances to service_role;
revoke execute on function public.financial_assert_transaction_balanced() from public,anon,authenticated;
revoke execute on function public.financial_validate_entry_account_currency() from public,anon,authenticated;
revoke execute on function public.financial_prevent_ledger_mutation() from public,anon,authenticated;
revoke execute on function public.financial_prevent_posted_transaction_mutation() from public,anon,authenticated;

-- Reversals are compensating transactions; original posted ledger rows remain immutable.
alter table public.financial_transactions
 add column reversal_of_transaction_id uuid references public.financial_transactions(id) on delete restrict;
create unique index financial_transactions_one_reversal_uq
 on public.financial_transactions(reversal_of_transaction_id) where reversal_of_transaction_id is not null;
create index financial_transactions_reversal_of_idx
 on public.financial_transactions(reversal_of_transaction_id) where reversal_of_transaction_id is not null;

create table public.partner_payout_settings (
 partner_id uuid not null references public.partners(id) on delete restrict,
 currency text not null check (currency ~ '^[A-Z0-9_]{2,12}$'),
 minimum_amount numeric(38,18) not null default 0 check (minimum_amount >= 0),
 enabled_methods text[] not null default array['bank_transfer','crypto','provider_managed']::text[],
 updated_at timestamptz not null default now(),
 primary key(partner_id,currency),
 constraint partner_payout_settings_methods_check check (
  cardinality(enabled_methods)>0 and enabled_methods <@ array['bank_transfer','crypto','provider_managed']::text[]
 )
);
alter table public.partner_payout_settings enable row level security;
revoke all on table public.partner_payout_settings from anon,authenticated;
grant all on table public.partner_payout_settings to service_role;
comment on table public.partner_payout_settings is 'Per-partner, per-currency payout threshold and enabled payout rails. Raw bank or wallet credentials are never stored here.';
comment on column public.financial_transactions.reversal_of_transaction_id is 'Links a compensating reversal transaction to its original posted transaction; original ledger rows remain immutable.';

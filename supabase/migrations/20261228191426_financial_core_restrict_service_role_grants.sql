revoke all on table public.financial_accounts,public.financial_transactions,public.financial_ledger_entries,
 public.payment_intents,public.payment_provider_transactions,public.payment_provider_events,
 public.financial_refunds,public.partner_accruals,public.partner_payout_requests,
 public.partner_payout_settings,public.financial_exchange_rates from service_role;
grant select,insert,update on table public.financial_accounts to service_role;
grant select,insert,update on table public.financial_transactions to service_role;
grant select,insert on table public.financial_ledger_entries to service_role;
grant select,insert,update on table public.payment_intents to service_role;
grant select,insert,update on table public.payment_provider_transactions to service_role;
grant select,insert,update on table public.payment_provider_events to service_role;
grant select,insert,update on table public.financial_refunds to service_role;
grant select,insert,update on table public.partner_accruals to service_role;
grant select,insert,update on table public.partner_payout_requests to service_role;
grant select,insert,update on table public.partner_payout_settings to service_role;
grant select,insert on table public.financial_exchange_rates to service_role;

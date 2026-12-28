create or replace view public.financial_account_balances with (security_invoker = true) as
select
 a.id as account_id,a.account_type,a.owner_telegram_id,a.partner_id,a.currency,a.status,
 coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)::numeric(38,18) as debit_total,
 coalesce(sum(case when e.side='credit' then e.amount else 0 end),0)::numeric(38,18) as credit_total,
 (coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)-coalesce(sum(case when e.side='credit' then e.amount else 0 end),0))::numeric(38,18) as debit_minus_credit,
 (case when a.account_type in ('user_available','user_reserved','partner_pending','partner_available','platform_revenue','refunds_payable')
  then coalesce(sum(case when e.side='credit' then e.amount else 0 end),0)-coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)
  else coalesce(sum(case when e.side='debit' then e.amount else 0 end),0)-coalesce(sum(case when e.side='credit' then e.amount else 0 end),0)
 end)::numeric(38,18) as balance_amount
from public.financial_accounts a
left join public.financial_ledger_entries e on e.account_id=a.id
group by a.id,a.account_type,a.owner_telegram_id,a.partner_id,a.currency,a.status;
grant select on table public.financial_account_balances to service_role;

-- Correct transaction ID lookup for header triggers versus ledger-entry triggers.
create or replace function public.financial_assert_transaction_balanced()
returns trigger language plpgsql security invoker set search_path=''
as $$
declare target_transaction_id uuid; target_status text; entry_count bigint;
begin
 if tg_table_name='financial_transactions' then
  target_transaction_id:=coalesce(new.id,old.id);
 else
  target_transaction_id:=coalesce(new.transaction_id,old.transaction_id);
 end if;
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

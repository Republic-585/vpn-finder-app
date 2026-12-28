-- Phase 2: sandbox-only internal balance operations.
-- Real RUB/EUR/USD accounts remain empty until a verified provider adapter is integrated.

alter table public.payment_intents drop constraint if exists payment_intents_selected_source_check;
alter table public.payment_intents add constraint payment_intents_selected_source_check
 check (selected_source = any (array['finder_balance','telegram_stars','ton_wallet','tron_wallet','external_provider','sandbox']::text[]));

create or replace function public.financial_ensure_user_accounts(p_telegram_id bigint,p_currency text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare a uuid; r uuid;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required'; end if;
 if p_telegram_id is null or p_telegram_id<=0 or p_currency not in ('RUB','EUR','USD','FTEST') then raise exception 'Invalid account request'; end if;
 if not exists(select 1 from public.telegram_profiles where telegram_id=p_telegram_id) then raise exception 'Telegram profile must exist'; end if;
 insert into public.financial_accounts(account_type,owner_telegram_id,currency) values('user_available',p_telegram_id,p_currency)
 on conflict(owner_telegram_id,account_type,currency) where owner_telegram_id is not null do nothing;
 insert into public.financial_accounts(account_type,owner_telegram_id,currency) values('user_reserved',p_telegram_id,p_currency)
 on conflict(owner_telegram_id,account_type,currency) where owner_telegram_id is not null do nothing;
 select id into a from public.financial_accounts where owner_telegram_id=p_telegram_id and account_type='user_available' and currency=p_currency and status='active';
 select id into r from public.financial_accounts where owner_telegram_id=p_telegram_id and account_type='user_reserved' and currency=p_currency and status='active';
 if a is null or r is null then raise exception 'Account initialization failed'; end if;
 return jsonb_build_object('available_account_id',a,'reserved_account_id',r,'currency',p_currency);
end; $$;

create or replace function public.financial_sandbox_topup(p_telegram_id bigint,p_amount numeric,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare i uuid; t uuid; ua uuid; ca uuid; old_amount numeric; n bigint; total numeric; ik text; tk text;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required'; end if;
 if p_telegram_id is null or p_telegram_id<=0 or p_amount is null or p_amount<=0 or p_amount>1000 or round(p_amount,2)<>p_amount then raise exception 'Sandbox top-up must be 0.01-1000.00 FTEST'; end if;
 if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9._:-]{8,80}$' then raise exception 'Invalid idempotency key'; end if;
 ik:='sandbox-topup-intent:'||p_telegram_id::text||':'||p_idempotency_key;
 tk:='sandbox-topup:'||p_telegram_id::text||':'||p_idempotency_key;
 select id,amount into i,old_amount from public.payment_intents where idempotency_key=ik and telegram_id=p_telegram_id;
 if i is not null then
  if old_amount<>p_amount then raise exception 'Idempotency key amount mismatch'; end if;
  select nullif(metadata->>'financial_transaction_id','')::uuid into t from public.payment_intents where id=i;
  return jsonb_build_object('intent_id',i,'transaction_id',t,'status','paid','idempotent',true,'currency','FTEST','amount',p_amount);
 end if;
 select count(*),coalesce(sum(amount),0) into n,total from public.payment_intents
 where telegram_id=p_telegram_id and purpose='wallet_topup' and currency='FTEST' and metadata->>'sandbox'='true' and created_at>now()-interval '24 hours';
 if n>=20 then raise exception 'Sandbox operation rate limit reached'; end if;
 if total+p_amount>10000 then raise exception 'Sandbox daily issuance limit reached'; end if;
 perform public.financial_ensure_user_accounts(p_telegram_id,'FTEST');
 select id into ua from public.financial_accounts where owner_telegram_id=p_telegram_id and account_type='user_available' and currency='FTEST' and status='active';
 insert into public.financial_accounts(account_type,system_key,currency) values('platform_clearing','sandbox_issuance','FTEST')
 on conflict(system_key,currency) where system_key is not null do nothing;
 select id into ca from public.financial_accounts where system_key='sandbox_issuance' and currency='FTEST' and status='active';
 insert into public.payment_intents(telegram_id,purpose,amount,currency,selected_source,status,idempotency_key,metadata,paid_at)
 values(p_telegram_id,'wallet_topup',p_amount,'FTEST','sandbox','paid',ik,jsonb_build_object('sandbox',true,'environment','test'),now()) returning id into i;
 insert into public.financial_transactions(transaction_type,status,idempotency_key,reference_type,reference_id,description,metadata,created_by_telegram_id)
 values('wallet_topup','draft',tk,'payment_intent',i::text,'Sandbox balance top-up',jsonb_build_object('sandbox',true,'environment','test'),p_telegram_id) returning id into t;
 insert into public.financial_ledger_entries(transaction_id,account_id,side,amount,currency,description)
 values(t,ca,'debit',p_amount,'FTEST','Sandbox issuance'),(t,ua,'credit',p_amount,'FTEST','Sandbox user balance credit');
 update public.financial_transactions set status='posted',posted_at=now() where id=t;
 update public.payment_intents set metadata=metadata||jsonb_build_object('financial_transaction_id',t::text),reference_type='financial_transaction',reference_id=t::text,updated_at=now() where id=i;
 return jsonb_build_object('intent_id',i,'transaction_id',t,'status','paid','idempotent',false,'currency','FTEST','amount',p_amount);
end; $$;

create or replace function public.financial_create_sandbox_checkout(p_telegram_id bigint,p_amount numeric,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare i uuid; old_amount numeric; old_status text; ik text;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required'; end if;
 if p_telegram_id is null or p_telegram_id<=0 or p_amount is null or p_amount<=0 or p_amount>1000 or round(p_amount,2)<>p_amount then raise exception 'Sandbox checkout must be 0.01-1000.00 FTEST'; end if;
 if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9._:-]{8,80}$' then raise exception 'Invalid idempotency key'; end if;
 perform public.financial_ensure_user_accounts(p_telegram_id,'FTEST');
 ik:='sandbox-checkout-intent:'||p_telegram_id::text||':'||p_idempotency_key;
 select id,amount,status into i,old_amount,old_status from public.payment_intents where idempotency_key=ik and telegram_id=p_telegram_id;
 if i is not null then
  if old_amount<>p_amount then raise exception 'Idempotency key amount mismatch'; end if;
  return jsonb_build_object('intent_id',i,'status',old_status,'idempotent',true,'currency','FTEST','amount',p_amount,'selected_source','finder_balance');
 end if;
 insert into public.payment_intents(telegram_id,purpose,amount,currency,selected_source,status,idempotency_key,reference_type,reference_id,expires_at,metadata)
 values(p_telegram_id,'service_purchase',p_amount,'FTEST','finder_balance','created',ik,'sandbox_service','finder-demo-service',now()+interval '15 minutes',jsonb_build_object('sandbox',true,'environment','test','label','Demo service checkout')) returning id into i;
 return jsonb_build_object('intent_id',i,'status','created','idempotent',false,'currency','FTEST','amount',p_amount,'selected_source','finder_balance');
end; $$;

create or replace function public.financial_pay_sandbox_checkout(p_telegram_id bigint,p_intent_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare p public.payment_intents%rowtype; ua uuid; ra uuid; bal numeric; t uuid; tk text;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required'; end if;
 if p_telegram_id is null or p_telegram_id<=0 or p_intent_id is null then raise exception 'Invalid checkout request'; end if;
 select * into p from public.payment_intents where id=p_intent_id and telegram_id=p_telegram_id for update;
 if not found then raise exception 'Checkout not found'; end if;
 if p.metadata->>'sandbox'<>'true' or p.currency<>'FTEST' or p.purpose<>'service_purchase' or p.selected_source<>'finder_balance' then raise exception 'Not a sandbox Finder Balance checkout'; end if;
 if p.status='paid' then
  select nullif(metadata->>'financial_transaction_id','')::uuid into t from public.payment_intents where id=p_intent_id;
  return jsonb_build_object('intent_id',p_intent_id,'transaction_id',t,'status','paid','idempotent',true,'currency','FTEST','amount',p.amount);
 end if;
 if p.status not in ('created','awaiting_payment') then raise exception 'Checkout is not payable'; end if;
 if p.expires_at is not null and p.expires_at<now() then
  update public.payment_intents set status='expired',updated_at=now() where id=p_intent_id;
  return jsonb_build_object('intent_id',p_intent_id,'status','expired','idempotent',false,'currency','FTEST','amount',p.amount);
 end if;
 perform public.financial_ensure_user_accounts(p_telegram_id,'FTEST');
 select id into ua from public.financial_accounts where owner_telegram_id=p_telegram_id and account_type='user_available' and currency='FTEST' and status='active';
 select balance_amount into bal from public.financial_account_balances where account_id=ua;
 if coalesce(bal,0)<p.amount then raise exception 'Insufficient Finder test balance'; end if;
 insert into public.financial_accounts(account_type,system_key,currency) values('platform_revenue','sandbox_revenue','FTEST')
 on conflict(system_key,currency) where system_key is not null do nothing;
 select id into ra from public.financial_accounts where system_key='sandbox_revenue' and currency='FTEST' and status='active';
 tk:='sandbox-checkout-pay:'||p_intent_id::text;
 select id into t from public.financial_transactions where idempotency_key=tk;
 if t is null then
  insert into public.financial_transactions(transaction_type,status,idempotency_key,reference_type,reference_id,description,metadata,created_by_telegram_id)
  values('service_payment','draft',tk,'payment_intent',p_intent_id::text,'Sandbox service purchase',jsonb_build_object('sandbox',true,'environment','test','payment_intent_id',p_intent_id::text),p_telegram_id) returning id into t;
  insert into public.financial_ledger_entries(transaction_id,account_id,side,amount,currency,description)
  values(t,ua,'debit',p.amount,'FTEST','Sandbox service payment'),(t,ra,'credit',p.amount,'FTEST','Sandbox platform revenue');
  update public.financial_transactions set status='posted',posted_at=now() where id=t;
 end if;
 update public.payment_intents set status='paid',paid_at=now(),updated_at=now(),metadata=metadata||jsonb_build_object('financial_transaction_id',t::text) where id=p_intent_id;
 return jsonb_build_object('intent_id',p_intent_id,'transaction_id',t,'status','paid','idempotent',false,'currency','FTEST','amount',p.amount,'balance_after',bal-p.amount);
end; $$;

revoke all on function public.financial_ensure_user_accounts(bigint,text) from public,anon,authenticated;
revoke all on function public.financial_sandbox_topup(bigint,numeric,text) from public,anon,authenticated;
revoke all on function public.financial_create_sandbox_checkout(bigint,numeric,text) from public,anon,authenticated;
revoke all on function public.financial_pay_sandbox_checkout(bigint,uuid) from public,anon,authenticated;
grant execute on function public.financial_ensure_user_accounts(bigint,text) to service_role;
grant execute on function public.financial_sandbox_topup(bigint,numeric,text) to service_role;
grant execute on function public.financial_create_sandbox_checkout(bigint,numeric,text) to service_role;
grant execute on function public.financial_pay_sandbox_checkout(bigint,uuid) to service_role;
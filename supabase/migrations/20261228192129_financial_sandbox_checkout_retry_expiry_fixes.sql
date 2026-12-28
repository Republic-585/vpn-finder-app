-- Keep repeated sandbox checkout creation status-accurate and persist expiration.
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
revoke all on function public.financial_create_sandbox_checkout(bigint,numeric,text) from public,anon,authenticated;
revoke all on function public.financial_pay_sandbox_checkout(bigint,uuid) from public,anon,authenticated;
grant execute on function public.financial_create_sandbox_checkout(bigint,numeric,text) to service_role;
grant execute on function public.financial_pay_sandbox_checkout(bigint,uuid) to service_role;
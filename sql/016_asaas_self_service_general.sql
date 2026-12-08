create unique index if not exists idx_asaas_self_service_open
on public.company_subscriptions (company_id)
where billing_provider = 'asaas'
  and metadata->>'source' = 'self_service'
  and status in ('pending', 'active', 'trialing', 'past_due', 'suspended');

create or replace function public.apply_asaas_payment(
  p_subscription text, p_payment text, p_amount numeric, p_method text,
  p_due date, p_paid date, p_environment text
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare s public.company_subscriptions%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_paid timestamptz;
begin
  select * into s from public.company_subscriptions
    where billing_provider='asaas' and external_subscription_id=p_subscription
      and metadata->>'environment'=p_environment
      and company_id <> '063e1612-21cd-4cfc-b037-0980a8bb9f80'
      and (metadata->>'source'='self_service'
        or (p_environment='test' and metadata->>'pilot'='asaas_one'))
    for update;
  if not found then return 'not_enrolled'; end if;
  if s.status not in ('pending','active') then return 'inactive'; end if;
  if p_amount is distinct from s.amount
    or p_method is null or p_method not in ('pix','boleto','credit_card')
    or p_paid is null or p_due is null or p_payment is null then
    raise exception 'Invalid Asaas payment';
  end if;
  if exists(select 1 from public.subscription_payments
      where subscription_id=s.id and provider='asaas' and external_payment_id=p_payment) then
    return 'duplicate';
  end if;
  v_start := p_due::timestamp at time zone 'America/Sao_Paulo';
  v_end := (p_due + interval '1 month') at time zone 'America/Sao_Paulo';
  v_paid := p_paid::timestamp at time zone 'America/Sao_Paulo';
  insert into public.subscription_payments
    (subscription_id, company_id, provider, payment_method, status, amount, currency,
     external_payment_id, paid_at, due_at, metadata)
  values (s.id,s.company_id,'asaas',p_method,'approved',p_amount,'BRL',p_payment,
    v_paid,v_start,jsonb_build_object('environment',p_environment,'source','asaas_webhook'));
  update public.company_subscriptions set
    status='active', billing_method=p_method,
    current_period_start=case when current_period_end is null or v_end > current_period_end then v_start else current_period_start end,
    current_period_end=greatest(current_period_end,v_end),
    next_payment_at=greatest(current_period_end,v_end),
    last_paid_at=greatest(last_paid_at,v_paid),updated_at=now()
  where id=s.id;
  return 'applied';
end;
$$;
revoke all on function public.apply_asaas_payment(text,text,numeric,text,date,date,text) from public,anon,authenticated;
grant execute on function public.apply_asaas_payment(text,text,numeric,text,date,date,text) to service_role;


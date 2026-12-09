CREATE OR REPLACE FUNCTION public.apply_asaas_payment(p_subscription text, p_payment text, p_amount numeric, p_method text, p_due date, p_paid date, p_environment text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.company_subscriptions%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_paid timestamptz;
begin
  select * into s from public.company_subscriptions
    where billing_provider='asaas' and external_subscription_id=p_subscription
      and metadata->>'environment'=p_environment
      and (company_id <> '063e1612-21cd-4cfc-b037-0980a8bb9f80' or (p_environment='production' and metadata->>'gvcell_renewal'='true'))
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
$function$;

CREATE OR REPLACE FUNCTION public.billing_company_can_operate(p_company uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select case when p_company='063e1612-21cd-4cfc-b037-0980a8bb9f80' then exists (
        select 1 from public.company_subscriptions s
        where s.company_id=p_company and s.current_period_end>now()
          and (
            (s.status='active' and s.billing_provider='manual' and s.metadata->>'source'='manual_pix_gvcell')
            or (s.status in ('active','canceled') and s.billing_provider='asaas'
                and s.metadata->>'environment'='production' and s.metadata->>'gvcell_renewal'='true'
                and exists (select 1 from public.subscription_payments p
                    where p.subscription_id=s.id and p.status='approved'))
          )
    ) else not exists (select 1 from public.billing_onboarding where company_id = p_company)
        or exists (
            select 1 from public.company_subscriptions s
            join public.billing_onboarding o on o.company_id = s.company_id
            where s.company_id = p_company and s.status = 'active'
                and o.completed_at is not null and s.billing_provider = 'asaas'
                and s.metadata->>'environment' = 'production'
                and s.current_period_end > now()
                and exists (select 1 from public.subscription_payments p
                    where p.subscription_id = s.id and p.status = 'approved')
        )
    end;
$function$;

CREATE OR REPLACE FUNCTION public.nekko_paid_plan(p_company uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select p.code from public.company_subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    where s.company_id = p_company and (s.status = 'active' or (s.company_id='063e1612-21cd-4cfc-b037-0980a8bb9f80' and s.status='canceled'
        and s.billing_provider='asaas' and s.metadata->>'gvcell_renewal'='true'
        and exists (select 1 from public.subscription_payments sp where sp.subscription_id=s.id and sp.status='approved')))
      and s.current_period_end > now()
      and (
        (s.billing_provider = 'asaas' and s.metadata->>'environment' = 'production'
          and (s.company_id <> '063e1612-21cd-4cfc-b037-0980a8bb9f80' or s.metadata->>'gvcell_renewal'='true'))
        or (s.billing_provider = 'manual' and s.metadata->>'source' = 'plan_acceptance_test'
          and s.company_id in ('39a3915a-9c0d-449c-9776-b93c650f222d','23f1abb1-8701-44ed-bc2b-bd99a8cff319','cebdb9a7-51b5-4082-9dc1-5d51972df479'))
        or (s.company_id = '063e1612-21cd-4cfc-b037-0980a8bb9f80'
          and s.billing_provider='manual' and s.metadata->>'source'='manual_pix_gvcell'
          and p.code='alta_demanda')
      )
    order by (s.billing_provider = 'asaas') desc, s.current_period_end desc, s.created_at desc, s.id desc limit 1;
$function$;

begin;

create table public.service_order_weekly_usage (
    order_id uuid primary key,
    company_id uuid not null references public.companies(id) on delete cascade,
    recorded_at timestamptz not null
);
alter table public.service_order_weekly_usage enable row level security;
revoke all on public.service_order_weekly_usage from public, anon, authenticated;
create index service_order_weekly_usage_company_date
    on public.service_order_weekly_usage(company_id, recorded_at);

create function public.nekko_paid_plan(p_company uuid)
returns text language sql stable security definer set search_path = ''
as $$
    select p.code from public.company_subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    where s.company_id = p_company
      and p_company <> '063e1612-21cd-4cfc-b037-0980a8bb9f80'
      and s.billing_provider = 'asaas' and s.status = 'active'
      and s.metadata->>'environment' = 'production'
      and s.current_period_end > now()
    order by s.current_period_end desc, s.created_at desc, s.id desc limit 1;
$$;

create function public.nekko_os_week(p_at timestamptz)
returns timestamptz language sql stable set search_path = ''
as $$
    select date_trunc('week', p_at at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
$$;

create function public.nekko_weekly_os_limit(p_plan text)
returns integer language sql immutable set search_path = ''
as $$
    select case p_plan when 'baixa_demanda' then 10 when 'media_demanda' then 25 end;
$$;

create function public.nekko_plan_usage(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
    v_plan text;
    v_limit integer;
    v_week timestamptz;
    v_used integer;
begin
    if auth.uid() is null or not exists (
        select 1 from public.company_members
        where company_id = p_company and profile_id = auth.uid() and active and archived_at is null
    ) then
        raise exception 'Empresa indisponível.' using errcode = '42501';
    end if;
    v_plan := public.nekko_paid_plan(p_company);
    v_limit := public.nekko_weekly_os_limit(v_plan);
    if v_limit is null then return jsonb_build_object('plan',v_plan); end if;
    v_week := public.nekko_os_week(now());
    select count(*) into v_used from public.service_order_weekly_usage
        where company_id=p_company and recorded_at >= v_week and recorded_at < v_week + interval '7 days';
    return jsonb_build_object('plan',v_plan,'limit',v_limit,'used',v_used,
        'remaining',greatest(v_limit-v_used,0),'resets_at',v_week + interval '7 days');
end;
$$;
revoke all on function public.nekko_plan_usage(uuid) from public, anon;
grant execute on function public.nekko_plan_usage(uuid) to authenticated;

create function public.nekko_record_order_usage()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
    v_plan text;
    v_limit integer;
    v_now timestamptz;
    v_week timestamptz;
begin
    if tg_op = 'UPDATE' and old.company_id is distinct from new.company_id
       and (public.nekko_paid_plan(old.company_id) is not null or public.nekko_paid_plan(new.company_id) is not null) then
        raise exception 'A empresa de uma OS existente não pode ser alterada.';
    end if;
    if new.company_id is null or new.company_id = '063e1612-21cd-4cfc-b037-0980a8bb9f80' then return new; end if;
    if tg_op = 'UPDATE' then
        if (new.order_type='dealer' and old.order_type is distinct from new.order_type)
            or (new.customer_quote_id is not null and old.customer_quote_id is distinct from new.customer_quote_id) then
            if public.nekko_paid_plan(new.company_id)='baixa_demanda' then
                raise exception 'OS de lojistas e conversão de orçamentos estão disponíveis a partir do NEKKO BUSINESS.';
            end if;
        end if;
        return new;
    end if;

    perform pg_advisory_xact_lock(hashtextextended(new.company_id::text, 918));
    v_plan := public.nekko_paid_plan(new.company_id);
    if v_plan='baixa_demanda' and (new.order_type='dealer' or new.customer_quote_id is not null) then
        raise exception 'OS de lojistas e conversão de orçamentos estão disponíveis a partir do NEKKO BUSINESS.';
    end if;
    v_limit := public.nekko_weekly_os_limit(v_plan);
    v_now := clock_timestamp();
    v_week := public.nekko_os_week(v_now);
    if v_limit is not null and (
        select count(*) from public.service_order_weekly_usage
        where company_id=new.company_id and recorded_at >= v_week and recorded_at < v_week + interval '7 days'
    ) >= v_limit then
        raise exception 'Limite semanal de % novas OS atingido. Você ainda pode operar as OS existentes.', v_limit;
    end if;
    insert into public.service_order_weekly_usage values (new.id,new.company_id,v_now);
    return new;
end;
$$;

lock table public.service_orders in share row exclusive mode;
insert into public.service_order_weekly_usage(order_id,company_id,recorded_at)
select id,company_id,created_at from public.service_orders
where company_id is not null and company_id <> '063e1612-21cd-4cfc-b037-0980a8bb9f80'
  and created_at >= public.nekko_os_week(now());
create trigger nekko_record_order_usage after insert or update of company_id, order_type, customer_quote_id
on public.service_orders for each row execute function public.nekko_record_order_usage();

create function public.nekko_check_store_limit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_limit integer;
begin
    if new.active is not true then return new; end if;
    if tg_op = 'UPDATE' then
        if old.active is true and new.company_id = old.company_id then return new; end if;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.company_id::text, 918));
    v_limit := case public.nekko_paid_plan(new.company_id)
        when 'baixa_demanda' then 1 when 'media_demanda' then 2 when 'alta_demanda' then 4 end;
    if v_limit is not null and (
        select count(*) from public.stores where company_id=new.company_id and active and id<>new.id
    ) >= v_limit then
        raise exception 'Seu plano permite até % lojas ativas.',v_limit;
    end if;
    return new;
end;
$$;
create trigger nekko_check_store_limit before insert or update of company_id, active
on public.stores for each row execute function public.nekko_check_store_limit();

create function public.nekko_check_business_features()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_company uuid;
begin
    if tg_table_name = 'company_members' then
        if new.role='CEO' or new.active is not true or new.archived_at is not null then return new; end if;
        if tg_op='UPDATE' then
            if old.role<>'CEO' and old.active and old.archived_at is null and old.company_id=new.company_id then return new; end if;
        end if;
        v_company:=new.company_id;
    elsif tg_table_name='customer_quotes' then
        v_company:=new.company_id;
    else
        select company_id into v_company from public.stores where id=new.store_id;
    end if;
    if public.nekko_paid_plan(v_company)='baixa_demanda' then
        raise exception 'Equipe e orçamentos autônomos estão disponíveis a partir do NEKKO BUSINESS.';
    end if;
    return new;
end;
$$;
create trigger nekko_check_team before insert or update of active,role,company_id,archived_at
on public.company_members for each row execute function public.nekko_check_business_features();
create trigger nekko_check_quote before insert on public.customer_quotes
for each row execute function public.nekko_check_business_features();
create trigger nekko_check_registration_link before insert or update of token,store_id
on public.customer_registration_links for each row execute function public.nekko_check_business_features();

revoke all on function public.nekko_paid_plan(uuid), public.nekko_os_week(timestamptz),
    public.nekko_weekly_os_limit(text), public.nekko_record_order_usage(),
    public.nekko_check_store_limit(), public.nekko_check_business_features() from public, anon, authenticated;

create function public.nekko_store_comparison(p_company uuid)
returns table(store_name text, orders_created bigint, sales_total numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
    v_start timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
    v_end timestamptz := (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo';
begin
    if not exists (select 1 from public.company_members
        where company_id=p_company and profile_id=auth.uid() and role='CEO' and active and archived_at is null)
       or public.nekko_paid_plan(p_company) is distinct from 'alta_demanda' then
        raise exception 'Comparativo de lojas disponível para o CEO do NEKKO Enterprise.' using errcode='42501';
    end if;
    return query select st.name,
        (select count(*) from public.service_orders so where so.company_id=p_company and so.store_id=st.id
            and so.created_at>=v_start and so.created_at<v_end),
        (select coalesce(sum(sa.total_price),0)::numeric from public.sales sa where sa.company_id=p_company and sa.store_id=st.id
            and sa.created_at>=v_start and sa.created_at<v_end)
        from public.stores st where st.company_id=p_company and st.active order by st.name;
end;
$$;
revoke all on function public.nekko_store_comparison(uuid) from public, anon;
grant execute on function public.nekko_store_comparison(uuid) to authenticated;

commit;

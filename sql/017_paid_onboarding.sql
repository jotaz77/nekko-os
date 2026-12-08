create table if not exists public.billing_onboarding (
    user_id uuid primary key references auth.users(id) on delete restrict,
    company_id uuid unique not null references public.companies(id) on delete restrict,
    completed_at timestamptz
);
alter table public.billing_onboarding enable row level security;
revoke all on public.billing_onboarding from public, anon, authenticated;
grant select on public.billing_onboarding to service_role;

create or replace function public.prepare_billing_onboarding(p_user uuid, p_email text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
    v_company uuid;
begin
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 0));
    select company_id into v_company from public.billing_onboarding where user_id = p_user;
    if found then return v_company; end if;
    if exists (select 1 from public.company_members where profile_id = p_user)
        or exists (select 1 from public.companies where owner_id = p_user) then
        return null;
    end if;
    insert into public.profiles (id) values (p_user) on conflict (id) do nothing;
    insert into public.companies (owner_id, name, email)
    values (p_user, 'Nova empresa', p_email)
    returning id into v_company;
    insert into public.billing_onboarding (user_id, company_id) values (p_user, v_company);
    return v_company;
end;
$$;
revoke all on function public.prepare_billing_onboarding(uuid,text) from public, anon, authenticated;
grant execute on function public.prepare_billing_onboarding(uuid,text) to service_role;

create or replace function public.billing_company_can_operate(p_company uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
    select not exists (select 1 from public.billing_onboarding where company_id = p_company)
        or exists (
            select 1 from public.company_subscriptions s
            join public.billing_onboarding o on o.company_id = s.company_id
            where s.company_id = p_company and s.status = 'active'
                and o.completed_at is not null and s.billing_provider = 'asaas'
                and s.metadata->>'environment' = 'production'
                and s.current_period_end > now()
                and exists (select 1 from public.subscription_payments p
                    where p.subscription_id = s.id and p.status = 'approved')
        );
$$;
revoke all on function public.billing_company_can_operate(uuid) from public, anon;
grant execute on function public.billing_company_can_operate(uuid) to authenticated;

create or replace function public.complete_billing_onboarding(
    p_name text, p_document text, p_phone text, p_email text
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
    v_company uuid;
    v_subscription uuid;
begin
    if auth.uid() is null or length(trim(coalesce(p_name, ''))) not between 1 and 160 then
        raise exception 'Informe o nome da empresa.';
    end if;
    select company_id into v_company from public.billing_onboarding
    where user_id = auth.uid() and completed_at is null for update;
    if not found then raise exception 'Cadastro inicial indisponível.'; end if;

    select s.id into v_subscription
    from public.company_subscriptions s
    where s.company_id = v_company and s.status = 'active'
        and s.billing_provider = 'asaas' and s.metadata->>'environment' = 'production'
        and s.current_period_end > now()
        and exists (select 1 from public.subscription_payments p
            where p.subscription_id = s.id and p.status = 'approved')
    order by s.current_period_end desc limit 1 for update;
    if not found then raise exception 'A assinatura ainda aguarda pagamento confirmado.'; end if;

    update public.companies set name = trim(p_name), document = nullif(trim(p_document), ''),
        phone = nullif(trim(p_phone), ''), email = coalesce(nullif(trim(p_email), ''), email)
    where id = v_company and owner_id = auth.uid();
    insert into public.company_members (company_id, profile_id, role, active)
    values (v_company, auth.uid(), 'CEO', true);
    update public.billing_onboarding set completed_at = now() where user_id = auth.uid();
    return v_company;
end;
$$;
revoke all on function public.complete_billing_onboarding(text,text,text,text) from public, anon;
grant execute on function public.complete_billing_onboarding(text,text,text,text) to authenticated;

-- New company provisioning goes through the server, before membership is granted.
create policy billing_server_company_insert on public.companies
    as restrictive for insert to authenticated with check (false);
create policy billing_membership_insert on public.company_members
    as restrictive for insert to authenticated with check (public.billing_company_can_operate(company_id));
create policy billing_membership_update on public.company_members
    as restrictive for update to authenticated
    using (public.billing_company_can_operate(company_id))
    with check (public.billing_company_can_operate(company_id));
create policy billing_store_insert on public.stores
    as restrictive for insert to authenticated with check (public.billing_company_can_operate(company_id));
revoke execute on function public.create_company(text,text,text,text) from public, anon, authenticated;

-- Keep access rules for existing companies and require payment for onboarded companies.
do $$
declare table_name text;
begin
    foreach table_name in array array[
        'customer_quotes', 'customers', 'inventory_movements', 'inventory_products',
        'sales', 'service_orders', 'technicians'
    ] loop
        execute format(
            'create policy billing_operational_access on public.%I as restrictive for all to authenticated
              using (public.billing_company_can_operate(company_id))
              with check (public.billing_company_can_operate(company_id))',
            table_name
        );
    end loop;
end;
$$;

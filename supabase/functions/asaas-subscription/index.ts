import { createClient } from "npm:@supabase/supabase-js@2";

const openStatuses = ["pending", "active", "trialing", "past_due", "suspended"];
const production = Deno.env.get("ASAAS_BILLING_ENVIRONMENT") === "production";
const environment = production ? "production" : "test";
const keyName = production ? "ASAAS_API_KEY" : "ASAAS_SANDBOX_API_KEY";
const base = production ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
const gvcellCompany = "063e1612-21cd-4cfc-b037-0980a8bb9f80";
const productionToken = Deno.env.get("ASAAS_WEBHOOK_TOKEN")?.trim();
const configured = Boolean(Deno.env.get(keyName)) && (!production ||
  Boolean(productionToken && /^\S{32,255}$/.test(productionToken) &&
    productionToken !== Deno.env.get("ASAAS_SANDBOX_WEBHOOK_TOKEN")?.trim()));
const origin = Deno.env.get("ASAAS_SANDBOX_APP_ORIGIN") || "https://nekko-os.vercel.app";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers });
}

async function asaas(path: string, method = "GET", body?: object) {
  const key = Deno.env.get(keyName);
  if (!key) throw new Error("missing_key");
  return await fetch(base + path, {
    method,
    headers: { access_token: key, "Content-Type": "application/json", "User-Agent": "NEKKO-OS" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
}

function invoiceUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if ((production ? ["https://www.asaas.com", "https://asaas.com"].includes(url.origin) : url.origin === "https://sandbox.asaas.com") && !url.username && !url.password) return url.href;
  } catch { /* Invalid provider URL. */ }
  return null;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reply({}, 405);

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply({}, 401);
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user?.email_confirmed_at || !user.email) return reply({}, 401);

    const { action, companyId: requestedCompany, cpfCnpj, planId, billingName } = await request.json();
    let companyId = requestedCompany;
    if (action === "onboarding") {
      if (!production || !configured) return reply({ enabled: false, sandbox: !production });
      const prepared = await db.rpc("prepare_billing_onboarding", { p_user: user.id, p_email: user.email });
      if (prepared.error) throw prepared.error;
      companyId = prepared.data;
    }
    if (typeof companyId !== "string" || !/^[0-9a-f-]{36}$/i.test(companyId)) {
      return reply(action === "status" ? { enabled: false } : {}, action === "status" ? 200 : 403);
    }

    const { data: company, error: companyError } = await db.from("companies")
      .select("id,name").eq("id", companyId).eq("owner_id", user.id).maybeSingle();
    if (companyError) throw companyError;
    if (!company) return reply({}, 403);
    const isGvcell = company.id === gvcellCompany;
    if (isGvcell && !production) return reply({ enabled: false }, action === "status" ? 200 : 403);

    const { data: rows, error: rowsError } = await db.from("company_subscriptions")
      .select("id,plan_id,status,amount,currency,next_payment_at,current_period_end,billing_provider,external_subscription_id,metadata")
      .eq("company_id", company.id).in("status", isGvcell ? [...openStatuses, "canceled"] : openStatuses);
    if (rowsError) throw rowsError;
    const subscription = rows.find(row => row.status !== "canceled" && row.billing_provider === "asaas" &&
      row.metadata?.environment === environment &&
      (row.metadata?.source === "self_service" || (!production && row.metadata?.pilot === "asaas_one")));
    const manualCycle = isGvcell
      ? rows.find(row => row.billing_provider === "manual" && row.metadata?.source === "manual_pix_gvcell")
      : null;
    const renewalAvailableAt = [
      manualCycle?.current_period_end,
      ...rows.filter(row => isGvcell && row.status === "canceled" && row.metadata?.gvcell_renewal === true)
        .map(row => row.current_period_end),
    ].filter((value): value is string => typeof value === "string")
      .sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null;
    const blockingRows = rows.filter(row => row.status !== "canceled" && row.id !== manualCycle?.id);
    const canStart = blockingRows.length === 0 &&
      (!renewalAvailableAt || Date.parse(renewalAvailableAt) <= Date.now());
    const externalId = subscription?.external_subscription_id;
    const linked = typeof externalId === "string" && /^sub_[a-z0-9_]+$/i.test(externalId);
    const canPay = linked && (subscription?.status === "pending" || subscription?.status === "past_due" ||
      (subscription?.status === "active" && subscription.current_period_end &&
        Date.parse(subscription.current_period_end) <= Date.now()));
    if (action === "status" || action === "onboarding") {
      const { data: onboarding, error: onboardingError } = await db.from("billing_onboarding")
        .select("completed_at").eq("company_id", company.id).maybeSingle();
      if (onboardingError) throw onboardingError;
      const { data: approved, error: paymentError } = onboarding && subscription?.status === "active"
        ? await db.from("subscription_payments").select("id").eq("subscription_id", subscription.id)
          .eq("status", "approved").limit(1).maybeSingle()
        : { data: null, error: null };
      if (paymentError) throw paymentError;
      return reply({
      companyId: company.id, onboarding: Boolean(onboarding && !onboarding.completed_at),
      ready: Boolean(production && onboarding && !onboarding.completed_at && approved &&
        subscription?.current_period_end && Date.parse(subscription.current_period_end) > Date.now()),
      pendingSubscription: subscription ? {
        plan_id: subscription.plan_id, status: subscription.status, amount: subscription.amount,
        currency: subscription.currency, next_payment_at: subscription.next_payment_at,
        billing_cycle: subscription.metadata?.billing_cycle,
      } : null,
      enabled: configured, sandbox: !production, canStart, annualAvailable: configured,
      allowedPlanCode: isGvcell ? "alta_demanda" : null, renewalAvailableAt,
      canCancel: configured && linked,
      canContinue: configured && Boolean(canPay),
      });
    }

    if (!configured) return reply({ error: "Asaas indisponível." }, 503);

    if (action === "continue" && canPay) {
      const response = await asaas("/subscriptions/" + externalId + "/payments?limit=20");
      if (!response.ok) return reply({ error: "Falha ao consultar a cobrança no Asaas." }, 502);
      const { data } = await response.json();
      const payment = data?.find((item: { status: string }) => item.status === "PENDING" || item.status === "OVERDUE");
      const url = invoiceUrl(payment?.invoiceUrl);
      return url ? reply({ url }) : reply({ error: "A cobrança ainda não está disponível. Tente novamente em instantes." }, 409);
    }

    if (action === "cancel" && linked) {
      const response = await asaas("/subscriptions/" + externalId, "DELETE");
      if (!response.ok) return reply({ error: "Cancelamento ainda não confirmado. Atualize a página." }, 502);
      const { error } = await db.from("company_subscriptions")
        .update({ status: "canceled", next_payment_at: null, cancel_at_period_end: false, updated_at: new Date().toISOString() })
        .eq("company_id", company.id).eq("id", subscription!.id).eq("external_subscription_id", externalId);
      if (error) throw error;
      return reply({ canceled: true });
    }

    const annual = action === "start_annual";
    if ((!annual && action !== "start") || !canStart) return reply({ error: "Já existe uma assinatura ou tentativa em andamento." }, 409);
    const { data: onboarding, error: onboardingError } = await db.from("billing_onboarding")
      .select("completed_at").eq("company_id", company.id).maybeSingle();
    if (onboardingError) throw onboardingError;
    if (onboarding && !production) return reply({ error: "Contratação indisponível no momento." }, 409);
    const name = onboarding && !onboarding.completed_at
      ? (typeof billingName === "string" ? billingName.trim() : "")
      : company.name;
    if (!name || name.length > 160) return reply({ error: "Informe o nome do pagador." }, 400);
    const document = typeof cpfCnpj === "string" ? cpfCnpj.replace(/\D/g, "") : "";
    if (!/^(\d{11}|\d{14})$/.test(document)) return reply({ error: "Informe um CPF ou CNPJ válido." }, 400);

    if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) return reply({}, 400);
    const { data: plan, error: planError } = await db.from("subscription_plans")
      .select("id,name,amount,code").eq("id", planId).eq("billing_interval", "month")
      .eq("currency", "BRL").eq("active", true).gt("amount", 0).maybeSingle();
    if (planError) throw planError;
    if (!plan || (isGvcell && plan.code !== "alta_demanda")) return reply({ error: "Plano indisponível." }, 400);

    const amount = annual ? Math.round(Number(plan.amount) * 100) / 10 : Number(plan.amount);
    const { data: attempt, error: reserveError } = await db.from("company_subscriptions").insert({
      company_id: company.id, plan_id: plan.id, billing_provider: "asaas", status: "pending",
      amount, currency: "BRL", billing_method: null,
      metadata: { environment, source: "self_service", ...(annual ? { billing_cycle: "annual" } : {}), ...(isGvcell ? { gvcell_renewal: true } : {}) },
    }).select("id").single();
    if (reserveError?.code === "23505") return reply({ error: "Já existe uma tentativa em andamento." }, 409);
    if (reserveError) throw reserveError;

    async function releaseAttempt() {
      const { error } = await db.from("company_subscriptions").update({ status: "canceled" })
        .eq("id", attempt.id).is("external_subscription_id", null);
      if (error) throw error;
    }

    let customer;
    try {
      const response = await asaas("/customers", "POST", {
        name, cpfCnpj: document, email: user.email,
        externalReference: company.id, notificationDisabled: true,
      });
      if (!response.ok) throw new Error("customer_rejected");
      customer = await response.json();
      if (!/^cus_[a-z0-9_]+$/i.test(customer.id)) throw new Error("invalid_customer");
    } catch {
      await releaseAttempt();
      return reply({ error: "O Asaas não aceitou os dados do cliente. Confira o CPF ou CNPJ." }, 502);
    }

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo",
      year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const response = await asaas("/subscriptions", "POST", {
      customer: customer.id, billingType: "UNDEFINED", value: amount,
      nextDueDate: today, cycle: annual ? "YEARLY" : "MONTHLY",
      description: "NEKKO OS — " + plan.name + (annual ? " (anual)" : ""),
      externalReference: attempt.id,
    });
    if (!response.ok) {
      if ([400, 401, 403, 422].includes(response.status)) {
        await releaseAttempt();
        return reply({ error: "O Asaas recusou a criação da assinatura." }, 502);
      }
      throw new Error("unconfirmed_subscription");
    }
    const created = await response.json();
    if (!/^sub_[a-z0-9_]+$/i.test(created.id)) throw new Error("invalid_subscription");
    const { error: linkError } = await db.from("company_subscriptions")
      .update({ external_subscription_id: created.id, external_customer_id: customer.id })
      .eq("id", attempt.id).is("external_subscription_id", null);
    if (linkError) throw linkError;
    return reply({ created: true });
  } catch {
    return reply({ error: "Operação não confirmada. Atualize a página para consultar a assinatura." }, 503);
  }
});

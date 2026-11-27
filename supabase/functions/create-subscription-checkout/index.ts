import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

const json = (body: Record<string, unknown>, status = 200, origin = "") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });

Deno.serve(async (req: Request) => {
  const appUrl = Deno.env.get("NEKKO_APP_URL");
  const origin = req.headers.get("origin") ?? "";
  const allowedOrigin = appUrl ? new URL(appUrl).origin : "";

  if (req.method === "OPTIONS") {
    if (!allowedOrigin || origin !== allowedOrigin) {
      return new Response("Origin not allowed", { status: 403 });
    }
    return new Response("ok", { headers: corsHeaders(allowedOrigin) });
  }

  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405, allowedOrigin);
  }

  if (!appUrl || !allowedOrigin) {
    return json({ error: "Configuração pendente: defina NEKKO_APP_URL nos secrets da função." }, 500);
  }
  if (origin !== allowedOrigin) {
    return json({ error: "Origem não autorizada." }, 403, allowedOrigin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN_TEST");

  if (!supabaseUrl || !anonKey || !serviceRoleKey || !mpToken) {
    return json({ error: "Configuração incompleta no servidor." }, 500, allowedOrigin);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return json({ error: "Autenticação necessária." }, 401, allowedOrigin);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user?.id || !user.email) {
    return json({ error: "Sessão inválida ou e-mail não disponível." }, 401, allowedOrigin);
  }

  let body: { company_id?: string; plan_code?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corpo da solicitação inválido." }, 400, allowedOrigin);
  }

  const companyId = body.company_id;
  const planCode = body.plan_code;
  if (!companyId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) {
    return json({ error: "Empresa inválida." }, 400, allowedOrigin);
  }
  if (!planCode || !["baixa_demanda", "media_demanda", "alta_demanda"].includes(planCode)) {
    return json({ error: "Plano inválido." }, 400, allowedOrigin);
  }

  const { data: membership, error: membershipError } = await admin
    .from("company_members")
    .select("id, role, active")
    .eq("company_id", companyId)
    .eq("profile_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (membershipError || !membership || membership.role !== "CEO") {
    return json({ error: "Somente o CEO ativo da empresa pode iniciar a contratação." }, 403, allowedOrigin);
  }

  const { data: company, error: companyError } = await admin
    .from("companies")
    .select("id, name")
    .eq("id", companyId)
    .maybeSingle();

  if (companyError || !company) {
    return json({ error: "Empresa não encontrada." }, 404, allowedOrigin);
  }

  if (company.name.trim().toLowerCase() === "gvcell") {
    return json({ error: "A GVCELL possui cobrança legada manual. A migração precisa ser autorizada e planejada separadamente." }, 409, allowedOrigin);
  }

  const { data: plan, error: planError } = await admin
    .from("subscription_plans")
    .select("id, code, name, amount, currency, active")
    .eq("code", planCode)
    .eq("active", true)
    .maybeSingle();

  if (planError || !plan) {
    return json({ error: "Plano indisponível." }, 404, allowedOrigin);
  }

  const { data: existing, error: existingError } = await admin
    .from("company_subscriptions")
    .select("id, status")
    .eq("company_id", companyId)
    .in("status", ["pending", "trialing", "active", "past_due"])
    .limit(1);

  if (existingError) {
    return json({ error: "Não foi possível verificar a assinatura atual." }, 500, allowedOrigin);
  }
  if (existing && existing.length > 0) {
    return json({ error: "Esta empresa já possui uma assinatura pendente ou vigente." }, 409, allowedOrigin);
  }

  const localSubscriptionId = crypto.randomUUID();
  const { error: insertError } = await admin
    .from("company_subscriptions")
    .insert({
      id: localSubscriptionId,
      company_id: companyId,
      plan_id: plan.id,
      status: "pending",
      billing_provider: "mercadopago",
      billing_method: "credit_card",
      amount: plan.amount,
      currency: plan.currency,
      metadata: { environment: "test", checkout_created: false },
    });

  if (insertError) {
    return json({ error: "Não foi possível iniciar o registro da assinatura." }, 500, allowedOrigin);
  }

  const backUrl = new URL("/", appUrl);
  backUrl.searchParams.set("subscription_return", "1");

  const mpResponse = await fetch("https://api.mercadopago.com/preapproval", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${mpToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      reason: `NEKKO OS - ${plan.name}`,
      external_reference: localSubscriptionId,
      payer_email: "test_user_7003682160852156228@testuser.com",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: Number(plan.amount),
        currency_id: "BRL",
      },
      back_url: backUrl.toString(),
      notification_url: `${supabaseUrl}/functions/v1/mercadopago-webhook`,
      status: "pending",
    }),
  });

  const providerRawBody = await mpResponse.text();
  let mpData: Record<string, unknown> = {};
  try {
    mpData = providerRawBody ? JSON.parse(providerRawBody) : {};
  } catch {
    mpData = {};
  }

  if (!mpResponse.ok || !mpData?.id || !mpData?.init_point) {
    await admin.from("company_subscriptions").update({
      status: "canceled",
      metadata: {
        environment: "test",
        checkout_created: false,
        provider_error_status: mpResponse.status,
        provider_error_message: typeof mpData?.message === "string" ? mpData.message : null,
        provider_error_cause: Array.isArray(mpData?.cause) ? mpData.cause : null,
        provider_request_id: mpResponse.headers.get("x-request-id") ?? mpResponse.headers.get("x-correlation-id"),
      },
      updated_at: new Date().toISOString(),
    }).eq("id", localSubscriptionId);

    return json({
      error: "O Mercado Pago não conseguiu criar o checkout de teste.",
      provider_status: mpResponse.status,
      provider_message: typeof mpData?.message === "string" ? mpData.message : undefined,
      provider_cause: Array.isArray(mpData?.cause) ? mpData.cause : undefined,
      provider_error: typeof mpData?.error === "string" ? mpData.error : undefined,
      provider_request_id: mpResponse.headers.get("x-request-id") ?? mpResponse.headers.get("x-correlation-id") ?? undefined,
      provider_content_type: mpResponse.headers.get("content-type") ?? undefined,
      provider_response_excerpt: providerRawBody ? providerRawBody.slice(0, 3000) : "(resposta vazia)",
    }, 502, allowedOrigin);
  }

  const { error: updateError } = await admin
    .from("company_subscriptions")
    .update({
      external_subscription_id: String(mpData.id),
      metadata: {
        environment: "test",
        checkout_created: true,
        ...(typeof mpData.application_id === "number" || typeof mpData.application_id === "string"
          ? { mercadopago_application_id: String(mpData.application_id) } : {}),
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", localSubscriptionId);

  if (updateError) {
    return json({ error: "Checkout criado, mas não foi possível salvar a referência local. Não tente criar outro; procure o suporte técnico." }, 500, allowedOrigin);
  }

  return json({
    subscription_id: localSubscriptionId,
    checkout_url: mpData.init_point,
    status: "pending",
    environment: "test",
  }, 200, allowedOrigin);
});

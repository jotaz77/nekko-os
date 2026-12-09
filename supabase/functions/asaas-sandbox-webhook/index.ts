import { createClient } from "npm:@supabase/supabase-js@2";

const paidEvents = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);
const cancellationEvents = new Set(["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"]);
const methods: Record<string,string> = { PIX:"pix", BOLETO:"boleto", CREDIT_CARD:"credit_card" };

async function processPayment(payload: any, production: boolean): Promise<string> {
  const paid = paidEvents.has(payload.event);
  const canceled = cancellationEvents.has(payload.event);
  if (!paid && !canceled) return "ignored";

  const subscriptionId = paid ? payload.payment?.subscription : payload.subscription?.id;
  if (typeof subscriptionId !== "string" || !/^sub_[a-z0-9_]+$/i.test(subscriptionId)) return "ignored";

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const environment = production ? "production" : "test";
  const enrolled = db.from("company_subscriptions")
    .select("id,metadata,company_id")
    .eq("billing_provider","asaas").eq("external_subscription_id",subscriptionId)
    .eq("metadata->>environment",environment);
  const {data, error: enrollmentError} = await enrolled.maybeSingle();
  if (enrollmentError) throw enrollmentError;
  if (!data || (data.metadata?.source !== "self_service" && (production || data.metadata?.pilot !== "asaas_one"))) return "not_enrolled";

  if (data.company_id === "063e1612-21cd-4cfc-b037-0980a8bb9f80" &&
      (!production || data.metadata?.gvcell_renewal !== true)) return "not_enrolled";

  if (canceled) {
    const {error} = await db.from("company_subscriptions")
      .update({status:"canceled", next_payment_at:null, cancel_at_period_end:false, updated_at:new Date().toISOString()})
      .eq("id",data.id).eq("billing_provider","asaas")
      .eq("metadata->>environment",environment);
    if (error) throw error;
    return "canceled";
  }

  const id = payload.payment?.id;
  if (typeof id !== "string" || !/^pay_[a-z0-9_]+$/i.test(id)) return "ignored";
  const key = Deno.env.get(production ? "ASAAS_API_KEY" : "ASAAS_SANDBOX_API_KEY");
  if (!key) throw new Error("Missing Asaas sandbox key");
  const response = await fetch((production ? "https://api.asaas.com" : "https://api-sandbox.asaas.com") + "/v3/payments/" + id,{
    headers:{accept:"application/json",access_token:key,"User-Agent":"NEKKO-OS-Sandbox"},
    signal:AbortSignal.timeout(5500),redirect:"error",
  });
  if (!response.ok) throw new Error("Asaas verification failed");
  const payment = await response.json();
  if (payment.id !== id || payment.subscription !== subscriptionId ||
      !["RECEIVED","CONFIRMED"].includes(payment.status)) return "ignored";
  const {data: outcome,error} = await db.rpc("apply_asaas_payment",{
    p_subscription:subscriptionId,p_payment:id,p_amount:payment.value,
    p_method:methods[payment.billingType] ?? null,p_due:payment.originalDueDate || payment.dueDate,
    p_paid:payment.paymentDate || payment.confirmedDate,p_environment:environment,
  });
  if(error) throw error;
  return outcome;
}

const acceptedEvents = new Set(["PAYMENT_CREATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });

  const production = new URL(request.url).searchParams.get("environment") === "production";
  const expected = Deno.env.get(production ? "ASAAS_WEBHOOK_TOKEN" : "ASAAS_SANDBOX_WEBHOOK_TOKEN")?.trim();
  if (production && expected === Deno.env.get("ASAAS_SANDBOX_WEBHOOK_TOKEN")?.trim()) {
    return new Response(null, { status: 503 });
  }
  if (!expected) {
    return Response.json({ error: "Webhook Sandbox não configurado.", code: "SECRET_MISSING_OR_EMPTY" }, { status: 503 });
  }
  if (!/^\S{32,255}$/.test(expected)) {
    return Response.json({ error: "Formato inválido do segredo do webhook.", code: "SECRET_INVALID_FORMAT" }, { status: 503 });
  }

  const received = request.headers.get("asaas-access-token") ?? "";
  let mismatch = expected.length ^ received.length;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ (received.charCodeAt(i) || 0);
  }
  if (mismatch) return new Response(null, { status: 401 });

  try {
    const payload = await request.json();
    if (!payload || typeof payload.id !== "string" || typeof payload.event !== "string") {
      return new Response(null, { status: 400 });
    }
    if (acceptedEvents.has(payload.event)) {
      if (typeof payload.payment?.id !== "string") return new Response(null, { status: 400 });
      console.info(JSON.stringify({
        integration: "asaas-sandbox",
        event: payload.event,
        eventId: payload.id,
        paymentId: payload.payment.id,
      }));
    }
    try {
      const outcome = await processPayment(payload, production);
      if (outcome !== "ignored") console.info(JSON.stringify({ integration:"asaas-sandbox-pilot", event:payload.event, eventId:payload.id, outcome }));
    } catch {
      return new Response(null,{status:503});
    }
    return Response.json({ received: true });
  } catch {
    return new Response(null, { status: 400 });
  }
});

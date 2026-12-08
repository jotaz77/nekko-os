const sandboxUrl = "https://api-sandbox.asaas.com/v3";

function reply(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return reply({ error: "Método não permitido." }, 405);
  }

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey || request.headers.get("Authorization") !== `Bearer ${serviceRoleKey}`) {
    return reply({ error: "Acesso restrito ao operador do Supabase." }, 403);
  }

  const key = Deno.env.get("ASAAS_SANDBOX_API_KEY");
  if (!key) {
    return reply({ error: "Segredo ASAAS_SANDBOX_API_KEY ausente." }, 500);
  }

  try {
    const response = await fetch(`${sandboxUrl}/customers?limit=1`, {
      headers: {
        accept: "application/json",
        access_token: key,
        "User-Agent": "NEKKO-OS-Sandbox",
      },
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    await response.body?.cancel();
    if (!response.ok) {
      return reply({ error: "O Asaas Sandbox recusou a consulta.", asaas_status: response.status }, 502);
    }
    return reply({ ok: true, environment: "sandbox" });
  } catch {
    return reply({ error: "Falha de conexão com o Asaas Sandbox." }, 502);
  }
});

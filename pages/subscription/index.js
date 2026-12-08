// NEKKO OS — Página de planos e contratação

(() => {
    const ACTIVE_OR_BLOCKING_STATUSES = new Set([
        "active", "pending", "past_due", "trialing",
        "incomplete", "unpaid", "paused", "suspended"
    ]);

    const PLAN_PROFILES = {
        baixa_demanda: "Para assistências com menor volume de atendimentos.",
        media_demanda: "Para assistências com volume intermediário de atendimentos.",
        alta_demanda: "Para assistências com alto volume de atendimentos."
    };
    const PLAN_FEATURES = {
        baixa_demanda: ["Até 10 ordens de serviço por semana", "1 loja por empresa"],
        media_demanda: ["Até 15 ordens de serviço por semana", "Até 2 lojas por empresa"],
        alta_demanda: ["Ordens de serviço ilimitadas", "Até 4 filiais", "Todos os recursos dos outros planos", "Emissão de nota fiscal"]
    };
    const PLATFORM_FEATURES = ["Registro de vendas", "Dashboard de gestão"];

    const $ = id => document.getElementById(id);
    let appContext = null;
    let currentSubscription = null;
    let plans = [];
    let billingOnly = false;
    const selectedPlan = new URLSearchParams(location.search).get("plan");
    let billing = { enabled: false };

    async function billingAction(action, fields = {}) {
        const { data, error } = await supabaseClient.functions.invoke("asaas-subscription", {
            body: { action, companyId: appContext?.company?.id, ...fields }
        });
        if (error) {
            const body = await error.context?.json?.().catch(() => null);
            throw new Error(body?.error || "Não foi possível consultar a assinatura. Tente novamente.");
        }
        return data;
    }

    function billingButton(label, handler, form = null) {
        const button = document.createElement("button");
        button.type = form ? "submit" : "button";
        button.className = "primary-btn";
        button.textContent = label;
        (form || button).addEventListener(form ? "submit" : "click", async event => {
            event.preventDefault();
            if (button.disabled) return;
            button.disabled = true;
            try {
                await handler();
            } catch (error) {
                setState(error.message, "error");
            } finally {
                button.disabled = false;
            }
        });
        return button;
    }

    function renderBillingActions() {
        const actions = $("subscriptionActions");
        if (billingOnly && billing.canContinue) {
            actions.append(billingButton("Já paguei, verificar", () => window.location.reload()));
        }
        if (billing.canContinue) {
            actions.append(billingButton("Continuar pagamento", async () => {
                const { url } = await billingAction("continue");
                window.location.assign(url);
            }));
        }
        if (billing.canCancel) {
            actions.append(billingButton(
                currentSubscription?.status === "pending" ? "Cancelar tentativa" : "Cancelar assinatura",
                async () => {
                    if (!window.confirm("Encerrar esta assinatura no Asaas? As cobranças pagas ficarão no histórico.")) return;
                    await billingAction("cancel");
                    window.location.reload();
                }
            ));
        }
    }

    function setState(message, type = "info") {
        const el = $("pageState");
        if (!el) return;
        el.textContent = message;
        el.className = "panel page-state" + (type === "error" ? " is-error" : "");
        el.classList.remove("hidden");
    }

    function money(value, currency = "BRL") {
        const amount = Number(value);
        if (!Number.isFinite(amount)) return "Valor indisponível";
        return new Intl.NumberFormat("pt-BR", {
            style: "currency", currency
        }).format(amount);
    }

    function statusLabel(status) {
        const labels = {
            active: "Ativa", pending: "Pendente", past_due: "Pagamento pendente",
            trialing: "Em avaliação", incomplete: "Incompleta",
            unpaid: "Não paga", paused: "Pausada"
        };
        return labels[String(status || "").toLowerCase()] || status || "Indefinida";
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        }[char]));
    }

    async function loadContext() {
        const result = await Bootstrap.init();
        if (result.status === "LOGIN") {
            const login = new URL("../login/login.html", location.href);
            if (selectedPlan) login.searchParams.set("plan", selectedPlan);
            window.location.assign(login.href);
            return false;
        }
        billingOnly = result.status === "BILLING";
        if (billingOnly) {
            if (result.company && result.membership?.role !== Roles.CEO) {
                setState("A assinatura da empresa precisa ser regularizada pelo responsável.", "error");
                return false;
            }
            appContext = result.company ? { company: result.company } : null;
            billing = await billingAction(appContext ? "status" : "onboarding");
            if (billing.ready && billing.enabled) {
                window.location.replace("../company/create.html");
                return false;
            }
            if (billing.companyId) appContext = { company: { id: billing.companyId } };
            if (!billing.enabled) {
                setState("A contratação está temporariamente indisponível. Sua conta já pode ser usada para voltar a esta tela.", "error");
            }
            return true;
        }
        if (result.status !== "READY" || !result.context) {
            throw new Error("Conclua a configuração da empresa pelo menu de entrada.");
        }
        appContext = result.context;
        if (appContext.role !== Roles.CEO) {
            setState("Somente o CEO da empresa pode consultar e contratar planos.", "error");
            return false;
        }
        return true;
    }

    async function loadSubscription() {
        if (!appContext?.company?.id) return;
        const { data, error } = await supabaseClient
            .from("company_subscriptions")
            .select("id, plan_id, status, amount, currency, created_at, next_payment_at, cancel_at_period_end, billing_provider, external_subscription_id, last_paid_at, environment:metadata->>environment")
            .eq("company_id", appContext.company.id)
            .order("created_at", { ascending: false })
            .limit(20);

        if (error) throw error;

        const rows = data?.length ? data : billing.pendingSubscription ? [billing.pendingSubscription] : [];
        // A assinatura mais recente que esteja em estado ativo/bloqueante prevalece.
        currentSubscription = rows.find(row =>
            ACTIVE_OR_BLOCKING_STATUSES.has(String(row.status || "").toLowerCase())
        ) || null;

        if (!currentSubscription) return;

        let plan = null;
        if (currentSubscription.plan_id) {
            const result = await supabaseClient
                .from("subscription_plans")
                .select("name, code, amount, currency, billing_interval")
                .eq("id", currentSubscription.plan_id)
                .maybeSingle();
            if (result.error) throw result.error;
            plan = result.data;
        }

        $("currentPlanName").textContent = plan?.name || "Assinatura vinculada";
        const interval = (plan?.billing_interval || "month") === "year" ? "ano" : "mês";
        $("currentPlanDetails").textContent =
            `${money(currentSubscription.amount, currentSubscription.currency || plan?.currency || "BRL")} / ${interval}` +
            (currentSubscription.next_payment_at
                ? ` • Próxima cobrança: ${new Date(currentSubscription.next_payment_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
                : "");
        $("currentStatus").textContent = statusLabel(currentSubscription.status);
        $("currentSubscription").classList.remove("hidden");

        $("subscriptionLockMessage").textContent = "Consulte o status da assinatura vinculada a esta empresa.";
    }

    async function loadPlans() {
        const { data, error } = await supabaseClient
            .from("subscription_plans")
            .select("id, code, name, description, amount, currency, billing_interval, active")
            .eq("active", true)
            .order("amount", { ascending: true });
        if (error) throw error;
        plans = data || [];
    }

    function renderPlans() {
        const grid = $("plansGrid");
        grid.innerHTML = "";

        if (!plans.length) {
            setState("Nenhum plano está disponível para contratação no momento.", "error");
            return;
        }

        const orderedPlans = [...plans].sort((left, right) =>
            Number(right.code === selectedPlan) - Number(left.code === selectedPlan)
        );
        orderedPlans.forEach(plan => {
            const interval = plan.billing_interval === "year" ? "ano" : "mês";
            const featured = plan.code === "alta_demanda";
            const features = [...(PLAN_FEATURES[plan.code] ?? []), ...PLATFORM_FEATURES];
            const description = plan.description?.trim();
            const profile = description && description !== "Plano mensal NEKKO OS"
                ? description
                : PLAN_PROFILES[plan.code] ?? "Assinatura NEKKO OS";
            const card = document.createElement("article");
            card.className = `plan-card ${featured ? "featured" : ""}`;
            card.innerHTML = `
                <div class="plan-kicker">
                    <p class="eyebrow">NEKKO OS</p>
                    ${featured ? '<span class="plan-badge">Mais escolhido</span>' : ""}
                </div>
                <h2 class="plan-title">${escapeHtml(plan.name)}</h2>
                <p class="muted plan-profile">${escapeHtml(profile)}</p>
                <p class="plan-price">${money(plan.amount, plan.currency || "BRL")}<span class="price-interval"> / ${interval}</span></p>
                <div class="plan-benefits">
                    <p class="plan-benefits-title">O que inclui</p>
                    <ul>${features.map(feature => `<li>${escapeHtml(feature)}</li>`).join("")}</ul>
                </div>

            `;
            if (billing.enabled && billing.canStart && plan.billing_interval === "month") {
                const form = document.createElement("form");
                form.className = "sandbox-signup";
                const label = document.createElement("label");
                label.textContent = billing.sandbox ? "CPF ou CNPJ de teste" : "CPF ou CNPJ";
                const input = document.createElement("input");
                input.inputMode = "numeric";
                input.maxLength = 18;
                input.required = true;
                label.append(input);
                const name = document.createElement("input");
                name.autocomplete = "name";
                name.maxLength = 160;
                name.required = true;
                if (billing.onboarding) {
                    const nameLabel = document.createElement("label");
                    nameLabel.textContent = "Nome do pagador";
                    nameLabel.append(name);
                    form.append(nameLabel);
                }
                const button = billingButton(billing.sandbox ? "Assinar no Sandbox" : "Assinar", async () => {
                    await billingAction("start", { cpfCnpj: input.value, planId: plan.id, billingName: name.value });
                    try {
                        const { url } = await billingAction("continue");
                        window.location.assign(url);
                    } catch {
                        window.location.reload();
                    }
                }, form);
                form.append(label, button);
                card.append(form);
            }
            grid.appendChild(card);
        });

        setState(billing.enabled
            ? (billing.sandbox ? "Ambiente de teste Asaas." :
                billingOnly && billing.canContinue ? "Aguardando pagamento. Após pagar, volte aqui e clique em Já paguei, verificar." :
                "Pagamento processado pelo Asaas.")
            : "Novas assinaturas estão temporariamente indisponíveis. Você pode consultar os planos abaixo.");
    }

    document.addEventListener("DOMContentLoaded", async () => {
        document.querySelectorAll(".device-screen img").forEach(preview => {
            const showPreview = () => {
                if (preview.naturalWidth > 0) preview.closest(".device-screen").classList.add("has-preview");
            };
            preview.addEventListener("load", showPreview, { once: true });
            if (preview.complete) showPreview();
        });

        try {
            if (!(await loadContext())) return;
            await Promise.all([loadSubscription(), loadPlans()]);
            if (!billingOnly) billing = await billingAction("status");
            renderPlans();
            renderBillingActions();
        } catch (error) {
            console.error("[NEKKO OS] Erro na página de planos:", error);
            setState(error.message || "Não foi possível carregar os planos. Tente novamente mais tarde.", "error");
        }
    });
})();

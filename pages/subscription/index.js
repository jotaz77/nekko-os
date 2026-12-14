// NEKKO OS — Página de planos e contratação

(() => {
    const ACTIVE_OR_BLOCKING_STATUSES = new Set([
        "active", "pending", "past_due", "trialing",
        "incomplete", "unpaid", "paused", "suspended"
    ]);

    const $ = id => document.getElementById(id);
    let appContext = null;
    let currentSubscription = null;
    let plans = [];
    let billingOnly = false;
    const selection = new URLSearchParams(location.search);
    const selectedPlan = selection.get("plan");
    const annual = selection.get("cycle") === "annual";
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
            if (annual) login.searchParams.set("cycle", "annual");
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
            .select("id, plan_id, status, amount, currency, created_at, next_payment_at, cancel_at_period_end, billing_provider, external_subscription_id, last_paid_at, environment:metadata->>environment, billing_cycle:metadata->>billing_cycle")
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
        const interval = currentSubscription.billing_cycle === "annual" || plan?.billing_interval === "year" ? "ano" : "mês";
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
        plans = annual ? (data || []).filter(plan => plan.billing_interval === "month" && plan.currency === "BRL") : data || [];
    }

    function renderPlans() {
        const grid = $("plansGrid");
        grid.innerHTML = "";
        const cycleLink = $("switchBillingCycle");
        const otherCycle = new URL(location.href);
        if (annual) otherCycle.searchParams.delete("cycle");
        else otherCycle.searchParams.set("cycle", "annual");
        cycleLink.href = otherCycle.href;
        cycleLink.textContent = annual ? "Ver planos mensais" : "Ver planos anuais";
        cycleLink.hidden = false;

        if (!plans.length) {
            setState("Nenhum plano está disponível para contratação no momento.", "error");
            return;
        }

        const orderedPlans = [...plans].sort((left, right) =>
            Number(right.code === selectedPlan) - Number(left.code === selectedPlan)
        );
        orderedPlans.forEach(plan => {
            const interval = annual || plan.billing_interval === "year" ? "ano" : "mês";
            const amount = annual ? Math.round(Number(plan.amount) * 100) / 10 : plan.amount;
            const featured = plan.code === "alta_demanda";
            const { description: profile, features } = window.NekkoPlanBenefits.describe(plan.code);
            const card = document.createElement("article");
            card.className = `plan-card ${featured ? "featured" : ""}`;
            card.innerHTML = `
                <div class="plan-kicker">
                    <p class="eyebrow">NEKKO OS</p>
                    ${featured ? '<span class="plan-badge">Mais escolhido</span>' : ""}
                </div>
                <h2 class="plan-title">${escapeHtml(plan.name)}</h2>
                <p class="muted plan-profile">${escapeHtml(profile)}</p>
                <p class="plan-price">${money(amount, plan.currency || "BRL")}<span class="price-interval"> / ${interval}</span></p>
                <div class="plan-benefits">
                    <p class="plan-benefits-title">O que inclui</p>
                    <ul>${features.map(feature => `<li>${escapeHtml(feature)}</li>`).join("")}</ul>
                </div>

            `;
            if (billing.enabled && billing.canStart && (!annual || billing.annualAvailable === true) && plan.billing_interval === "month" &&
                (!billing.allowedPlanCode || plan.code === billing.allowedPlanCode)) {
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
                const button = billingButton(billing.sandbox ? "Assinar no Sandbox" : annual ? "Assinar plano anual" : "Assinar", async () => {
                    await billingAction(annual ? "start_annual" : "start", { cpfCnpj: input.value, planId: plan.id, billingName: name.value });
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

        if (billing.enabled && billing.renewalAvailableAt && Date.parse(billing.renewalAvailableAt) > Date.now()) {
            const date = new Date(billing.renewalAvailableAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
            setState(`Seu ciclo está pago. A renovação pelo Asaas ficará disponível em ${date}.`);
            return;
        }
        if (annual && billing.annualAvailable !== true && !billing.canContinue) {
            setState("A contratação anual ainda está indisponível.", "error");
            return;
        }
        setState(billing.enabled
            ? (billing.sandbox ? "Ambiente de teste Asaas." :
                billingOnly && billing.canContinue ? "Aguardando pagamento. Após pagar, volte aqui e clique em Já paguei, verificar." :
                "Pagamento processado pelo Asaas.")
            : billingOnly
                ? "A contratação está indisponível no momento. Sua conta foi reconhecida e você pode voltar a esta tela mais tarde."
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

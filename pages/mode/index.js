// =========================================
// NEKKO OS
// Mode Select
// =========================================

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
    return escapeHtml(value);
}

function logoMarkup(url, icon) {

    if (url) {
        return `
            <img
                src="${escapeAttribute(url)}"
                alt="Logo"
                loading="eager"
                onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');"
            >
            <i data-lucide="${icon}" class="hidden"></i>
        `;
    }

    return `<i data-lucide="${icon}"></i>`;
}

const modeScriptStarted = performance.now();

document.addEventListener("DOMContentLoaded", () => {

    const raw = sessionStorage.getItem("nekko_mode_context");

    if (!raw) {
        window.location.href = "../login/login.html";
        return;
    }

    const {
        user,
        company,
        membership,
        stores = []
    } = JSON.parse(raw);

    const grid = document.getElementById("modeGrid");

    if (!grid) return;

    grid.innerHTML = "";

    // ---------------------------------
    // Card CEO
    // ---------------------------------

    grid.innerHTML += `
        <button
            type="button"
            class="access-card enter-ceo w-full text-left p-4 sm:p-5"
            aria-label="Entrar como CEO"
        >
            <div class="relative z-10 flex items-center gap-4 h-full">

                <div class="access-logo">
                    ${logoMarkup(company?.logo_url, "crown")}
                </div>

                <div class="min-w-0 flex-1">
                    <p class="text-[10px] font-extrabold tracking-[.16em] text-[#4ADE80] uppercase">
                        Acesso executivo
                    </p>

                    <h2 class="mt-1 text-lg sm:text-xl font-extrabold tracking-[-.025em] truncate">
                        CEO
                    </h2>

                    <p class="mt-1 text-xs text-slate-400 truncate">
                        ${escapeHtml(company?.name || "Gerenciar toda a empresa")}
                    </p>
                </div>

                <i data-lucide="arrow-right" class="access-arrow w-5 h-5 shrink-0"></i>

            </div>
        </button>
    `;

    // ---------------------------------
    // Cards das lojas
    // ---------------------------------

    stores.forEach(store => {

        grid.innerHTML += `
            <button
                type="button"
                class="access-card enter-store w-full text-left p-4 sm:p-5"
                data-id="${escapeAttribute(store.id)}"
                aria-label="Entrar na loja ${escapeAttribute(store.name)}"
            >
                <div class="relative z-10 flex items-center gap-4 h-full">

                    <div class="access-logo">
                        ${logoMarkup(store.logo_url, "store")}
                    </div>

                    <div class="min-w-0 flex-1">
                        <p class="text-[10px] font-extrabold tracking-[.16em] text-[#8F9A9F] uppercase">
                            Loja
                        </p>

                        <h2 class="mt-1 text-lg sm:text-xl font-extrabold tracking-[-.025em] truncate">
                            ${escapeHtml(store.name)}
                        </h2>

                        <p class="mt-1 text-xs text-slate-400 truncate">
                            Acessar ambiente da unidade
                        </p>
                    </div>

                    <i data-lucide="arrow-right" class="access-arrow w-5 h-5 shrink-0"></i>

                </div>
            </button>
        `;

    });

    // ---------------------------------
    // Card Nova Loja
    // ---------------------------------

    grid.innerHTML += `
        <button
            type="button"
            id="create-store"
            class="new-store-card"
            aria-haspopup="dialog"
            aria-controls="storePlanDialog"
        >
            <i data-lucide="plus" aria-hidden="true"></i>
            Adicionar loja
        </button>
    `;

    // ---------------------------------
    // Entrar como CEO
    // ---------------------------------

    document
        .querySelector(".enter-ceo")
        ?.addEventListener("click", () => {

            Storage.setContext({
                user,
                company,
                store: null,
                role: Roles.CEO
            });

            sessionStorage.removeItem("nekko_mode_context");

            window.location.href = "../menu/ceo/index.html";
        });

    // ---------------------------------
    // Entrar como Loja
    // ---------------------------------

    document
        .querySelectorAll(".enter-store")
        .forEach(button => {

            button.addEventListener("click", () => {

                const store = stores.find(
                    s => s.id === button.dataset.id
                );

                if (!store) return;

                Storage.setContext({
                    user,
                    company,
                    store,
                    role: Roles.MANAGER
                });

                sessionStorage.removeItem("nekko_mode_context");

                window.location.href = "../menu/index.html";
            });
        });

    // ---------------------------------
    // Criar nova loja
    // ---------------------------------

    document.getElementById("create-store")
        ?.addEventListener("click", () => openStorePlan(company.id));

    window.lucide?.createIcons();

    if (document.documentElement.classList.contains("mode-welcoming")) {
        const minimum = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650;
        window.setTimeout(() => {
            document.documentElement.classList.remove("mode-welcoming");
        }, Math.max(0, minimum - (performance.now() - modeScriptStarted)));
    }
});

async function openStorePlan(companyId) {
    const dialog = document.getElementById("storePlanDialog");
    const message = document.getElementById("storePlanMessage");
    const usagePanel = document.getElementById("storePlanUsage");
    const next = document.getElementById("storePlanContinue");
    const plans = {
        baixa_demanda: { name: "NEKKO One", limit: 1 },
        media_demanda: { name: "NEKKO Business", limit: 2 },
        alta_demanda: { name: "NEKKO Enterprise", limit: 4 }
    };

    usagePanel.hidden = true;
    next.hidden = true;
    message.textContent = "Consultando seu plano e suas lojas ativas…";
    dialog.showModal();

    // Um resultado antigo não deve substituir o de um modal reaberto.
    const request = Symbol();
    dialog.planRequest = request;

    try {
        const [usage, activeStores] = await Promise.all([
            NekkoPlanUsage.load(companyId),
            Api.getStores(companyId)
        ]);
        if (dialog.planRequest !== request || !dialog.open) return;
        if (!usage) throw new Error("Uso do plano indisponível.");

        const plan = plans[usage.plan];
        const used = activeStores.length;
        if (!plan) {
            if (usage.plan !== null) throw new Error("Plano desconhecido.");
            message.textContent = "A empresa está sem plano com limite de lojas registrado.";
            usagePanel.querySelector("strong").textContent = `Lojas ativas: ${used}`;
            usagePanel.querySelector("progress").hidden = true;
            usagePanel.hidden = false;
            next.hidden = false;
            return;
        }

        const remaining = Math.max(0, plan.limit - used);
        message.textContent = remaining
            ? `Seu plano ${plan.name} permite até ${plan.limit} ${plan.limit === 1 ? "loja ativa" : "lojas ativas"}. ${remaining === 1 ? "Você pode adicionar mais 1 loja." : `Você pode adicionar mais ${remaining} lojas.`}`
            : `Seu plano ${plan.name} atingiu o limite de ${plan.limit} ${plan.limit === 1 ? "loja ativa" : "lojas ativas"}.`;
        usagePanel.querySelector("strong").textContent = `${used} de ${plan.limit} lojas ativas`;
        const progress = usagePanel.querySelector("progress");
        progress.max = plan.limit;
        progress.value = Math.min(used, plan.limit);
        progress.hidden = false;
        usagePanel.hidden = false;
        next.hidden = remaining === 0;
    } catch {
        if (dialog.planRequest === request && dialog.open) {
            message.textContent = "Não foi possível consultar o limite de lojas. Feche esta janela e tente novamente.";
        }
    }
}

(() => {
    const plans = {
        baixa_demanda: { stores: 1, weeklyOrders: 10, description: "Para assistências com uma loja e menor volume de reparos." },
        media_demanda: { stores: 2, weeklyOrders: 25, description: "Para assistências com mais atendimentos ou uma segunda unidade." },
        alta_demanda: { stores: 4, weeklyOrders: null, description: "Para equipes com alto volume de reparos e várias unidades." }
    };
    const commonFeatures = ["Controle de estoque", "Registro de vendas"];

    function describe(code) {
        const plan = plans[code];
        if (!plan) return { description: "Assinatura NEKKO OS", features: [...commonFeatures] };
        const orders = plan.weeklyOrders === null
            ? "Ordens de serviço ilimitadas"
            : `Até ${plan.weeklyOrders} ordens de serviço por semana`;
        const stores = plan.stores === 1 ? "1 loja por empresa" : `Até ${plan.stores} lojas por empresa`;
        const features = [orders, stores, ...commonFeatures];
        if (code === "baixa_demanda") {
            features.push("Dashboard com resumo operacional");
        } else {
            features.push("OS de lojistas", "Orçamentos pelo link da loja", "Equipe com permissões");
            features.push(code === "alta_demanda"
                ? "Dashboard avançado com comparação entre lojas"
                : "Dashboard com filtros por loja e período");
        }
        return { description: plan.description, features };
    }

    window.NekkoPlanBenefits = { describe };

    document.querySelectorAll("[data-landing-plan]").forEach(card => {
        const { description, features } = describe(card.dataset.landingPlan);
        card.querySelector(".plan-description").textContent = description;
        const items = features.map(feature => {
            const item = document.createElement("li");
            item.textContent = feature;
            return item;
        });
        card.querySelector("ul").replaceChildren(...items);
    });
})();

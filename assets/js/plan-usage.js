(() => {
    async function load(companyId) {
        const { data, error } = await supabaseClient.rpc("nekko_plan_usage", { p_company: companyId });
        if (error) {
            console.warn("[NEKKO OS] Uso do plano indisponível.", error.message);
            return null;
        }
        return data;
    }

    function render(usage) {
        const section = document.getElementById("weeklyOrderUsage");
        if (!section || !usage?.limit) return;
        const reset = new Date(usage.resets_at).toLocaleDateString("pt-BR", {
            day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo"
        });
        section.querySelector("strong").textContent = `${usage.used} de ${usage.limit} OS criadas nesta semana`;
        section.querySelector("p").textContent = usage.remaining
            ? `Restam ${usage.remaining} nesta semana. O limite renova em ${reset}.`
            : `Limite atingido. Você pode seguir trabalhando nas OS existentes. Renova em ${reset}.`;
        const progress = section.querySelector("progress");
        progress.max = usage.limit;
        progress.value = Math.min(usage.used, usage.limit);
        section.hidden = false;
    }

    window.NekkoPlanUsage = { load, render };
})();

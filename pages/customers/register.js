const token = new URLSearchParams(location.hash.slice(1)).get("link");
const form = document.querySelector("form");
const registrationStatus = document.getElementById("registration-status");
const button = form.querySelector("button");

if (!token || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) {
    registrationStatus.textContent = "Link de cadastro inválido.";
} else {
    const client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });

    async function loadRegistration() {
        const { data, error } = await client.rpc("customer_registration_context", { p_token: token }).maybeSingle();
        if (error || !data) {
            registrationStatus.textContent = "Link indisponível. Peça um novo link à loja.";
            return;
        }
        document.getElementById("registration-location").textContent = `${data.company_name} · ${data.store_name}`;
        registrationStatus.textContent = "";
        form.hidden = false;
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (button.disabled) return;
        const values = new FormData(form);
        const field = name => values.get(name).trim();
        const digits = name => field(name).replace(/\D/g, "");
        const customer = {
            name: field("name"), cpf: digits("cpf"), phone: digits("phone"), cep: digits("cep"),
            address: field("address"), number: field("number"), neighborhood: field("neighborhood"),
            city: field("city"), state: field("state").toUpperCase(), complement: field("complement")
        };
        if (customer.cpf.length !== 11 || ![10, 11].includes(customer.phone.length) || customer.cep.length !== 8) {
            registrationStatus.textContent = "Confira o CPF, o CEP e o telefone com DDD.";
            return;
        }

        button.disabled = true;
        registrationStatus.textContent = "Enviando solicitação…";
        try {
            const { error } = await client.rpc("submit_customer_quote", {
                p_token: token, p_customer: customer,
                p_equipment: { type: field("type"), brand: field("brand"), model: field("model") },
                p_issue: field("issue")
            });
            if (error) throw error;
            form.reset();
            form.hidden = true;
            registrationStatus.textContent = "Solicitação enviada. A loja entrará em contato para combinar o orçamento.";
        } catch {
            registrationStatus.textContent = "Não foi possível enviar. Confira os dados e tente novamente em alguns segundos.";
        } finally {
            button.disabled = false;
        }
    });

    loadRegistration().catch(() => {
        registrationStatus.textContent = "Não foi possível verificar o link. Atualize a página e tente novamente.";
    });
}

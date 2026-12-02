const token = new URLSearchParams(location.hash.slice(1)).get("link");
const form = document.querySelector("form");
const registrationStatus = document.getElementById("registration-status");
const button = form.querySelector("button");

const cepInput = form.elements.cep;
const cepStatus = document.getElementById("cep-status");
const viaCepFields = { address: "logradouro", neighborhood: "bairro", city: "localidade", state: "uf" };
const filledByCep = new Map();
let lookup;

cepInput.addEventListener("input", async () => {
    const cep = cepInput.value.replace(/\D/g, "").slice(0, 8);
    cepInput.value = cep.replace(/^(\d{5})(\d)/, "$1-$2");
    if (lookup?.cep === cep) return;
    lookup?.controller.abort();
    lookup = null;

    for (const [field, value] of filledByCep) {
        if (form.elements[field].value === value) form.elements[field].value = "";
    }
    filledByCep.clear();
    cepStatus.textContent = "";
    if (cep.length !== 8) return;

    const controller = new AbortController();
    lookup = { cep, controller };
    const previous = Object.fromEntries(Object.keys(viaCepFields).map(field => [field, form.elements[field].value]));
    cepStatus.textContent = "Consultando CEP…";
    try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (data.erro) {
            cepStatus.textContent = "CEP não encontrado. Confira o número ou preencha o endereço manualmente.";
            return;
        }

        for (const [field, key] of Object.entries(viaCepFields)) {
            const input = form.elements[field];
            if (data[key] && input.value === previous[field]) {
                input.value = data[key];
                filledByCep.set(field, input.value);
            }
        }
        cepStatus.textContent = "Confira o endereço e informe o número. Complete os campos que faltarem.";
    } catch {
        if (controller.signal.aborted) return;
        lookup = null;
        cepStatus.textContent = "Consulta indisponível. Você pode preencher o endereço manualmente.";
    }
});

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
        showCompanyLogo(document.getElementById("company-brand"), data.company_logo_url);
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

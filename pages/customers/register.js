const token = new URLSearchParams(location.hash.slice(1)).get("link");
const form = document.getElementById("quote-form");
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

    const actions = document.getElementById("customer-actions");
    const lookupForm = document.getElementById("lookup-form");
    const lookupStatus = document.getElementById("lookup-status");
    const results = document.getElementById("lookup-results");
    const lookupButton = lookupForm.querySelector("button");
    const actionButtons = actions.querySelectorAll("button");

    const carousel = document.getElementById("review-carousel");
    const reviewsStatus = document.getElementById("reviews-status");
    const reviewDialog = document.getElementById("review-dialog");
    const reviewForm = document.getElementById("review-form");
    const reviewStatus = document.getElementById("review-status");
    const publish = reviewForm.querySelector('[type="submit"]');
    let reviewTarget;

    async function loadReviews() {
        const { data, error } = await client.rpc("list_customer_reviews", { p_token: token });
        if (error) {
            reviewsStatus.textContent = "Comentários indisponíveis no momento.";
            return;
        }
        carousel.replaceChildren();
        reviewsStatus.textContent = data.length ? "" : "Esta loja ainda não recebeu comentários.";
        document.getElementById("review-navigation").hidden = data.length < 2;
        for (const review of data) {
            const item = document.createElement("li");
            const author = document.createElement("strong");
            const body = document.createElement("p");
            author.textContent = review.author;
            body.textContent = review.body;
            item.append(author, body);
            carousel.append(item);
        }
    }

    for (const [id, direction] of [["reviews-prev", -1], ["reviews-next", 1]]) {
        document.getElementById(id).addEventListener("click", () => {
            carousel.scrollBy({ left: direction * carousel.clientWidth });
        });
    }

    document.getElementById("close-review").addEventListener("click", () => reviewDialog.close());
    reviewDialog.addEventListener("cancel", event => {
        if (publish.disabled) event.preventDefault();
    });
    reviewDialog.addEventListener("close", () => { reviewTarget = null; });

    reviewForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!reviewTarget || publish.disabled) return;
        const target = reviewTarget;
        const cancel = document.getElementById("close-review");
        publish.disabled = cancel.disabled = true;
        reviewStatus.textContent = "Publicando…";
        try {
            const { data, error } = await client.rpc("submit_customer_review", {
                p_token: token, p_cpf: target.cpf, p_phone: target.phone,
                p_os_number: target.number, p_body: reviewForm.elements.comment.value.trim()
            });
            if (error) throw error;
            if (data === "published") {
                target.button.remove();
                reviewDialog.close();
                lookupStatus.textContent = "Seu comentário foi publicado.";
                await loadReviews();
                return;
            }
            const messages = {
                invalid_body: "Escreva um comentário de 8 a 500 caracteres.",
                not_eligible: "A avaliação está disponível para ordens entregues. Consulte a OS novamente.",
                already_reviewed: "Esta ordem já recebeu uma avaliação.",
                daily_limit: "Você já enviou duas avaliações hoje nesta empresa.",
                weekly_limit: "A empresa atingiu o limite de avaliações desta semana.",
                rate_limited: "Aguarde um minuto e tente novamente."
            };
            reviewStatus.textContent = messages[data] || "Não foi possível publicar o comentário.";
        } catch {
            reviewStatus.textContent = "Não foi possível concluir a operação. Tente novamente.";
        } finally {
            publish.disabled = cancel.disabled = false;
        }
    });

    for (const action of actionButtons) {
        action.addEventListener("click", () => {
            const showQuote = action.getAttribute("aria-controls") === form.id;
            form.hidden = !showQuote;
            lookupForm.hidden = showQuote;
            if (showQuote) {
                lookupForm.reset();
                results.replaceChildren();
                results.hidden = true;
                lookupStatus.textContent = "";
            }
            registrationStatus.textContent = "";
            for (const option of actionButtons) option.setAttribute("aria-pressed", String(option === action));
        });
    }

    lookupForm.addEventListener("submit", async event => {
        event.preventDefault();
        const cpf = lookupForm.elements.cpf.value.replace(/\D/g, "");
        const phone = lookupForm.elements.phone.value.replace(/\D/g, "");
        results.replaceChildren();
        results.hidden = true;
        if (cpf.length !== 11 || ![10, 11].includes(phone.length)) {
            lookupStatus.textContent = "Confira o CPF e o telefone com DDD.";
            return;
        }

        lookupButton.disabled = true;
        lookupStatus.textContent = "Consultando…";
        try {
            const { data, error } = await client.rpc("lookup_customer_order_status", {
                p_token: token, p_cpf: cpf, p_phone: phone
            });
            if (lookupForm.hidden) return;
            if (error) throw error;
            if (data?.rate_limited) {
                lookupStatus.textContent = "Muitas consultas nesta loja. Aguarde um minuto e tente novamente.";
                return;
            }
            if (!data?.length) {
                lookupStatus.textContent = "Nenhuma OS encontrada nesta loja com os dados informados.";
                return;
            }
            for (const order of data) {
                const item = document.createElement("li");
                const number = document.createElement("strong");
                number.textContent = `OS #${String(order.os_number).padStart(6, "0")}`;
                const status = document.createElement("span");
                status.className = "order-status";
                status.dataset.delivered = String(order.status === "Entregue");
                status.textContent = order.status;
                item.append(number, status);
                if (order.status === "Entregue") {
                    const review = document.createElement("button");
                    review.type = "button";
                    review.textContent = "Avaliar atendimento";
                    review.addEventListener("click", () => {
                        reviewTarget = { cpf, phone, number: order.os_number, button: review };
                        reviewForm.reset();
                        reviewStatus.textContent = "";
                        reviewDialog.showModal();
                    });
                    item.append(review);
                }
                results.append(item);
            }
            results.hidden = false;
            lookupStatus.textContent = data.length === 1 ? "1 ordem encontrada." : `${data.length} ordens encontradas.`;
        } catch {
            if (!lookupForm.hidden) lookupStatus.textContent = "Não foi possível consultar. Tente novamente em alguns instantes.";
        } finally {
            lookupButton.disabled = false;
        }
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
        actions.hidden = false;
        document.getElementById("customer-reviews").hidden = false;
        void loadReviews().catch(() => {
            reviewsStatus.textContent = "Comentários indisponíveis no momento.";
        });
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
            actionButtons[0].setAttribute("aria-pressed", "false");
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

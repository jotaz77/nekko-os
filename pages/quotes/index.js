document.addEventListener("DOMContentLoaded", async () => {
    const status = document.getElementById("status");
    const list = document.getElementById("quotes");
    const more = document.getElementById("more");
    let offset = 0;
    const pageSize = 30;

    function element(tag, value) {
        const node = document.createElement(tag);
        if (value) node.textContent = value;
        return node;
    }

    try {
        const { status: sessionStatus, context } = await Bootstrap.init();
        if (sessionStatus !== "READY") {
            location.href = "../login/login.html";
            return;
        }
        if (context.role === Roles.CEO) document.getElementById("back").href = "../menu/ceo/index.html";
        if (context.membership.role !== Roles.CEO && !context.permissions.includes("os.create")) {
            status.textContent = "Seu perfil precisa da permissão de criar ordens de serviço.";
            return;
        }

        async function load() {
            more.disabled = true;
            try {
                let query = supabaseClient.from("customer_quotes")
                    .select("id,customer,equipment,reported_issue,created_at,converted_at,stores(name)")
                    .eq("company_id", context.company.id)
                    .order("created_at", { ascending: false }).order("id")
                    .range(offset, offset + pageSize - 1);
                if (context.store?.id) query = query.eq("store_id", context.store.id);
                const { data, error } = await query;
                if (error) throw error;
                for (const quote of data) {
                    const customer = quote.customer;
                    const device = quote.equipment;
                    const article = element("article");
                    const header = element("header");
                    const badge = element("span", quote.converted_at ? "Transferido para OS" : "Orçamento");
                    badge.className = "status";
                    header.append(element("h2", customer.name), badge);
                    article.append(header, element("p", [quote.stores?.name,
                        new Date(quote.created_at).toLocaleString("pt-BR")].filter(Boolean).join(" · ")));
                    const info = element("dl");
                    const fields = {
                        "CPF": customer.cpf,
                        "Telefone": customer.phone,
                        "Endereço": [customer.address, customer.number, customer.complement, customer.neighborhood,
                            customer.city, customer.state, customer.cep].filter(Boolean).join(", "),
                        "Equipamento": [device.type, device.brand, device.model].join(" · "),
                        "Defeito informado": quote.reported_issue
                    };
                    for (const [label, value] of Object.entries(fields)) {
                        const field = element("div");
                        field.append(element("dt", label), element("dd", value));
                        info.append(field);
                    }
                    const actions = element("div");
                    actions.className = "actions";
                    const contact = element("a", "Conversar no WhatsApp");
                    contact.href = `https://wa.me/55${customer.phone}`;
                    contact.target = "_blank";
                    contact.rel = "noopener noreferrer";
                    actions.append(contact);
                    if (!quote.converted_at) {
                        const transfer = element("a", "Transferir para OS");
                        transfer.href = `../service-orders/create.html?quote=${encodeURIComponent(quote.id)}`;
                        actions.append(transfer);
                    }
                    article.append(info, actions);
                    list.append(article);
                }
                offset += data.length;
                status.textContent = offset ? "" : "Nenhum orçamento recebido.";
                more.hidden = data.length < pageSize;
            } catch (error) {
                console.error(error);
                status.textContent = "Não foi possível carregar os orçamentos.";
            } finally {
                more.disabled = false;
            }
        }

        more.addEventListener("click", load);
        await load();
    } catch (error) {
        console.error(error);
        status.textContent = "Não foi possível abrir os orçamentos.";
    }
});

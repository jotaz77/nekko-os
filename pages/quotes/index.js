document.addEventListener("DOMContentLoaded", async () => {
    const status = document.getElementById("status");
    const list = document.getElementById("quotes");
    const dialog = document.getElementById("delete-dialog");
    const confirmDelete = document.getElementById("confirm-delete");
    const deleteError = document.getElementById("delete-error");
    let pendingDelete;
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
        showCompanyLogo(document.getElementById("company-brand"), context.company.logo_url);
        if (context.role === Roles.CEO) document.getElementById("back").href = "../menu/ceo/index.html";
        if (context.membership.role !== Roles.CEO && !context.permissions.includes("os.create")) {
            status.textContent = "Seu perfil precisa da permissão de criar ordens de serviço.";
            return;
        }

        confirmDelete.addEventListener("click", async () => {
            const { quote, article } = pendingDelete;
            confirmDelete.disabled = true;
            try {
                const { error } = await supabaseClient.rpc("archive_customer_quote", { p_quote_id: quote.id });
                if (error) throw error;
                dialog.close();
                article.remove();
                offset = Math.max(0, offset - 1);
                if (!list.childElementCount && !more.hidden) await load();
                if (!list.childElementCount && more.hidden) status.textContent = "Nenhum orçamento recebido.";
                document.querySelector("h1").focus();
            } catch {
                deleteError.textContent = "Não foi possível excluir o orçamento. Tente novamente.";
            } finally {
                confirmDelete.disabled = false;
            }
        });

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
                    badge.className = quote.converted_at ? "status status-converted" : "status";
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
                    const remove = element("button", "Excluir orçamento");
                    remove.type = "button";
                    remove.className = "remove-quote";
                    remove.addEventListener("click", () => {
                        if (more.disabled) return;
                        pendingDelete = { quote, article };
                        deleteError.textContent = "";
                        document.getElementById("delete-description").textContent = quote.converted_at
                            ? `Remover o orçamento de ${customer.name} da lista? A OS vinculada será preservada.`
                            : `Remover o orçamento de ${customer.name} da lista?`;
                        dialog.showModal();
                    });
                    actions.append(remove);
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

        dialog.addEventListener("cancel", event => {
            if (confirmDelete.disabled) event.preventDefault();
        });
        document.getElementById("cancel-delete").addEventListener("click", () => {
            if (!confirmDelete.disabled) dialog.close();
        });
        more.addEventListener("click", load);
        await load();
    } catch (error) {
        console.error(error);
        status.textContent = "Não foi possível abrir os orçamentos.";
    }
});

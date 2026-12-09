// =========================================
// NEKKO OS
// Dashboard
// =========================================

let context = null;

let salesPeriod = "today";
let osPeriod = "today";
let storeId = "all";
let dashboardRequest = 0;
let dashboardLoading = false;
let performanceRequest = 0;
let performanceRows = [];
let editedSale = null;
const dashboardElement = id => document.getElementById(id);
const brMonth = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const countFormat = new Intl.NumberFormat("pt-BR");
const runningCounters = new WeakMap();


// =========================================
// Formatar moeda
// =========================================

function formatCurrency(value) {

    return Number(value || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });

}

// =========================================
// Filtro de vendas
// =========================================

function setSalesPeriod(period) {

    salesPeriod = period;

    updateSalesFilterButtons();

    loadDashboard();

}


// =========================================
// Atualizar botões do filtro
// =========================================

function updateSalesFilterButtons() {

    const buttons = {

        today:
            document.getElementById("salesToday"),

        week:
            document.getElementById("salesWeek"),

        month:
            document.getElementById("salesMonth")

    };


    Object.entries(buttons).forEach(
        ([key, button]) => {

            if (!button)
                return;


            if (key === salesPeriod) {

                button.className = `
                    px-4
                    py-2
                    rounded-xl
                    text-sm
                    font-medium
                    bg-green-500
                    text-black
                    transition
                `;

            }

            else {

                button.className = `
                    px-4
                    py-2
                    rounded-xl
                    text-sm
                    font-medium
                    bg-[#0F1411]
                    text-slate-400
                    border
                    border-[#29322C]
                    transition
                    hover:text-white
                `;

            }

        }
    );

}

// =========================================
// FILTRO DE OS
// =========================================

function setOsPeriod(period) {

    osPeriod = period;

    updateOsFilterButtons();

    loadDashboard();

}


// =========================================
// ATUALIZAR BOTÕES DO FILTRO DE OS
// =========================================

function updateOsFilterButtons() {

    const buttons = {

        today:
            document.getElementById("osToday"),

        week:
            document.getElementById("osWeek"),

        month:
            document.getElementById("osMonth")

    };


    Object.entries(buttons).forEach(
        ([key, button]) => {

            if (!button)
                return;


            if (key === osPeriod) {

                button.className = `
                    px-4
                    py-2
                    rounded-xl
                    text-sm
                    font-medium
                    bg-green-500
                    text-black
                    transition
                `;

            }

            else {

                button.className = `
                    px-4
                    py-2
                    rounded-xl
                    text-sm
                    font-medium
                    bg-[#0F1411]
                    text-slate-400
                    border
                    border-[#29322C]
                    transition
                    hover:text-white
                `;

            }

        }
    );

}

// =========================================
// CARREGAR LOJAS
// =========================================

async function loadStores() {

    const select =
        document.getElementById(
            "storeFilter"
        );


    if (!select)
        return;


    const stores =
        await Api.getStores(
            context.company.id
        );


    select.innerHTML = `

        <option value="all">
            Todas as lojas
        </option>

    `;


    stores.forEach(store => {

        select.innerHTML += `

            <option value="${store.id}">
                ${store.name}
            </option>

        `;

    });

}

// =========================================
// Carregar Dashboard
// =========================================

async function loadDashboard() {
    const request = ++dashboardRequest;
    dashboardLoading = true;
    if (dashboardElement("salesDialog").open) renderDashboardSales();

    try {

        const data =
            await Api.getDashboardData(
                context,
                salesPeriod,
                osPeriod,
                storeId
            );

        if (request !== dashboardRequest) return;
        dashboardLoading = false;
        window.dashboardData =
            data;

        renderDashboard(data);

    }

    catch (error) {
        if (request !== dashboardRequest) return;
        dashboardLoading = false;
        if (dashboardElement("salesDialog").open) {
            dashboardElement("salesTable").replaceChildren(dashboardText("p", "Não foi possível carregar as vendas.", "dashboard-muted"));
        }

        console.error(
            "Erro ao carregar dashboard:",
            error
        );

        alert(error.message);

    }

}


// =========================================
// Renderizar Dashboard
// =========================================

function renderDashboard(data) {

    // -----------------------------
    // Faturamento de OS entregue
    // -----------------------------

    animateValue(dashboardElement("osRevenue"), data.osRevenue);

    const partsCostElement = document.getElementById("partsCostRevenue");
    if (partsCostElement) {
        animateValue(partsCostElement, data.partsCost);
    }

    const osNetRevenueElement = document.getElementById("osNetRevenue");
    if (osNetRevenueElement) {
        animateValue(osNetRevenueElement, data.osNetRevenue);
    }

    const osNetCaption = document.getElementById("osNetCaption");
    if (osNetCaption) {
        osNetCaption.textContent = data.osNetRevenue < 0
            ? "O custo das peças supera o faturamento das OS entregues"
            : "Faturamento das OS entregues menos o custo das peças dessas OS";
    }

    document.getElementById("deliveredOrders").textContent =
        `${data.deliveredOrders} OS entregues`;

    // -----------------------------
    // Vendas
    // -----------------------------
    
    animateValue(dashboardElement("salesRevenue"), data.salesRevenue);
    
    
    animateValue(dashboardElement("salesCost"), data.salesCost);
    
    
    animateValue(dashboardElement("salesNetRevenue"), data.salesNetRevenue);
    
    
    document.getElementById("salesMargin").textContent =
        `${Number(data.salesMarginPercent || 0).toFixed(1)}% de margem`;
    
    
    document.getElementById("salesCount").textContent =
        `${data.salesCount} vendas registradas`;


    if (dashboardElement("salesDialog").open) renderDashboardSales();
}

function animateValue(element, target, format = formatCurrency) {
    const value = Number(target) || 0;
    const previous = Number(element.dataset.value) || 0;
    element.dataset.value = value;
    cancelAnimationFrame(runningCounters.get(element));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || value === previous) {
        element.textContent = format(value);
        return;
    }
    const startedAt = performance.now();
    const tick = now => {
        const progress = Math.min((now - startedAt) / 520, 1);
        element.textContent = format(previous + (value - previous) * (1 - (1 - progress) ** 3));
        if (progress < 1) runningCounters.set(element, requestAnimationFrame(tick));
    };
    runningCounters.set(element, requestAnimationFrame(tick));
}

function dashboardText(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    return element;
}

function dashboardAction(name, handler, className = "") {
    const button = dashboardText("button", name, "dashboard-button " + className);
    button.type = "button";
    button.addEventListener("click", handler);
    return button;
}

function renderDashboardSales() {
    const list = dashboardElement("salesTable");
    const sales = dashboardLoading ? null : window.dashboardData?.sales;
    if (!sales?.length) {
        list.replaceChildren(dashboardText("p", sales ? "Nenhuma venda encontrada neste período." : "Carregando vendas…", "dashboard-muted"));
        return;
    }
    const canEdit = context.membership?.role === Roles.CEO || context.role === Roles.CEO;
    list.replaceChildren(...sales.map(sale => {
        const card = dashboardText("article", "", "dashboard-sale");
        const details = document.createElement("div");
        const items = (sale.items || []).map(item => item.product_name).filter(Boolean);
        details.append(
            dashboardText("p", items.join(" · ") || sale.product_name || "Venda sem produtos detalhados"),
            dashboardText("p", new Date(sale.created_at).toLocaleString("pt-BR"), "dashboard-muted")
        );
        if (sale.customer_name) details.append(dashboardText("p", sale.customer_name, "dashboard-muted"));
        const actions = dashboardText("div", "", "dashboard-toolbar");
        actions.append(dashboardAction("Imprimir", () => printSale(sale.id)));
        if (canEdit) actions.append(dashboardAction("Editar cliente", () => openSaleEdit(sale)));
        actions.append(dashboardAction("Excluir", () => deleteSale(sale.id), "dashboard-sale-delete"));
        card.append(details, dashboardText("strong", formatCurrency(sale.total_price)), actions);
        return card;
    }));
}

function openSaleEdit(sale) {
    const form = dashboardElement("saleCustomerForm");
    editedSale = sale;
    for (const field of form.querySelectorAll("input")) field.value = sale[field.name] || "";
    dashboardElement("saleEditStatus").textContent = "";
    dashboardElement("saleEditDialog").showModal();
}

async function saveSaleCustomer(event) {
    event.preventDefault();
    if (!editedSale) return;
    const form = event.currentTarget;
    const updates = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim() || null]));
    const status = dashboardElement("saleEditStatus");
    const documentLength = updates.customer_document?.replace(/\D/g, "").length;
    const zipLength = updates.customer_zip_code?.replace(/\D/g, "").length;
    if ((updates.customer_document && ![11, 14].includes(documentLength)) || (updates.customer_zip_code && zipLength !== 8)) {
        status.textContent = "Confira o CPF/CNPJ ou o CEP informado.";
        return;
    }
    const sale = editedSale;
    const printTab = event.submitter?.value === "print" ? window.open("about:blank", "_blank") : null;
    if (printTab) printTab.opener = null;
    const buttons = [...form.querySelectorAll("button[type=submit]")];
    buttons.forEach(button => button.disabled = true);
    status.textContent = "Salvando…";
    try {
        const updateQuery = supabaseClient.from("sales").update(updates)
            .eq("id", sale.id).eq("company_id", context.company.id);
        const scopedQuery = sale.store_id ? updateQuery.eq("store_id", sale.store_id) : updateQuery.is("store_id", null);
        const { error } = await scopedQuery.select("id").single();
        if (error) throw error;
        Object.assign(sale, updates);
        dashboardElement("saleEditDialog").close();
        renderDashboardSales();
        if (printTab) printTab.location.href = new URL(`../sales/print.html?id=${encodeURIComponent(sale.id)}`, location.href).href;
    } catch {
        printTab?.close();
        status.textContent = "Não foi possível salvar os dados do cliente. Tente novamente.";
    } finally {
        buttons.forEach(button => button.disabled = false);
    }
}

function metricValue(row, metric) {
    return metric === "revenue"
        ? Number(row.sales_total) + Number(row.os_total)
        : Number(row[metric]);
}

function renderPerformanceBars(rows, container, metric, comparison = false) {
    const values = rows.map(row => metricValue(row, metric));
    const max = Math.max(1, ...values.map(Math.abs));
    const format = metric.endsWith("_count") ? value => countFormat.format(Math.round(value)) : formatCurrency;
    container.replaceChildren(...rows.map((row, index) => {
        const item = dashboardText("div", "", comparison ? "dashboard-compare-column" : "dashboard-performance-row");
        const label = brMonth.format(new Date(row.month_start + "T00:00:00Z"));
        const caption = dashboardText(comparison ? "small" : "span", comparison && index === 1 ? `${label} · até hoje` : label);
        const track = dashboardText("div", "", "dashboard-bar-track");
        track.setAttribute("aria-hidden", "true");
        const fill = dashboardText("span", "", "dashboard-bar-fill");
        fill.style.setProperty(comparison ? "--bar-height" : "--bar-width", `${Math.abs(values[index]) / max * 100}%`);
        const value = dashboardText("strong", format(0));
        track.append(fill);
        item.append(caption, track, value);
        animateValue(value, values[index], format);
        return item;
    }));
}

function renderPerformance() {
    renderPerformanceBars(performanceRows, dashboardElement("performanceBars"), dashboardElement("performanceMetric").value);
}

async function loadPerformance() {
    const request = ++performanceRequest;
    const comparison = dashboardElement("dashboardComparisonBars");
    const status = dashboardElement("performanceStatus");
    performanceRows = [];
    comparison.replaceChildren(dashboardText("p", "Carregando comparativo…", "dashboard-muted"));
    dashboardElement("performanceBars").replaceChildren();
    status.textContent = "Carregando desempenho…";
    try {
        const { data, error } = await supabaseClient.rpc("get_dashboard_performance", {
            p_company: context.company.id, p_store: storeId === "all" ? null : storeId
        });
        if (request !== performanceRequest) return;
        if (error) throw error;
        performanceRows = data || [];
        renderPerformanceBars(performanceRows.slice(-2), comparison, "revenue", true);
        if (dashboardElement("performanceDialog").open) renderPerformance();
        status.textContent = "";
    } catch (error) {
        if (request !== performanceRequest) return;
        status.textContent = "Não foi possível carregar o desempenho.";
        comparison.replaceChildren(dashboardText("p", status.textContent, "dashboard-muted"));
    }
}

function setupDashboardDialogs() {
    const sales = dashboardElement("salesDialog");
    const performanceDialog = dashboardElement("performanceDialog");
    dashboardElement("openSales").addEventListener("click", () => {
        renderDashboardSales();
        sales.showModal();
    });
    dashboardElement("openPerformance").addEventListener("click", () => {
        renderPerformance();
        performanceDialog.showModal();
    });
    dashboardElement("showSalePayments").addEventListener("click", () => {
        sales.close();
        openSalesPaymentModal();
    });
    dashboardElement("saleCustomerForm").addEventListener("submit", saveSaleCustomer);
    dashboardElement("performanceMetric").addEventListener("change", renderPerformance);
    document.querySelectorAll("[data-close-dashboard]").forEach(button => {
        button.addEventListener("click", () => button.closest("dialog").close());
    });
}

// =========================================
// MODAL — VENDAS POR PAGAMENTO
// =========================================

function openSalesPaymentModal() {

    const modal =
        document.getElementById(
            "salesPaymentModal"
        );


    if (!modal)
        return;


    const data =
        window.dashboardData;


    if (!data)
        return;


    const payments =
        data.salesByPayment || {};


    // -----------------------------
    // Valores
    // -----------------------------

    document.getElementById(
        "salesPaymentPix"
    ).textContent =
        formatCurrency(
            payments.pix || 0
        );


    document.getElementById(
        "salesPaymentDebit"
    ).textContent =
        formatCurrency(
            payments.debit || 0
        );


    document.getElementById(
        "salesPaymentCash"
    ).textContent =
        formatCurrency(
            payments.cash || 0
        );


    document.getElementById(
        "salesPaymentCreditCash"
    ).textContent =
        formatCurrency(
            payments.credit_cash || 0
        );


    document.getElementById(
        "salesPaymentCreditInstallments"
    ).textContent =
        formatCurrency(
            payments.credit_installments || 0
        );


    // -----------------------------
    // Total
    // -----------------------------

    document.getElementById(
        "salesPaymentTotal"
    ).textContent =
        formatCurrency(
            data.salesRevenue || 0
        );


    // -----------------------------
    // Mostrar modal
    // -----------------------------

    modal.classList.remove(
        "hidden"
    );


    lucide.createIcons();

}


// =========================================
// FECHAR MODAL
// =========================================

function closeSalesPaymentModal() {

    const modal =
        document.getElementById(
            "salesPaymentModal"
        );


    if (!modal)
        return;


    modal.classList.add(
        "hidden"
    );

}

// =========================================
// MODAL — OS ENTREGUES
// =========================================

function openOsDeliveredModal() {

    const modal =
        document.getElementById(
            "osDeliveredModal"
        );


    if (!modal)
        return;


    const data =
        window.dashboardData;


    if (!data)
        return;


    const orders =
        data.deliveredOrdersList || [];


    const list =
        document.getElementById(
            "osDeliveredList"
        );


    const count =
        document.getElementById(
            "osDeliveredCount"
        );


    const total =
        document.getElementById(
            "osDeliveredTotal"
        );


    if (!list || !count || !total)
        return;


    // ---------------------------------
    // Atualizar período
    // ---------------------------------

    const periodLabel = {

        today: "Hoje",

        week: "Esta semana",

        month: "Este mês"

    };


    document.getElementById(
        "osDeliveredModalPeriod"
    ).textContent =
        periodLabel[osPeriod] ||
        "Período selecionado";


    // ---------------------------------
    // Total
    // ---------------------------------

    const totalValue =
        orders.reduce(
            (sum, order) => {

                return sum +
                    Number(
                        order.price || 0
                    );

            },
            0
        );


    count.textContent =
        `${orders.length} OS entregues`;


    total.textContent =
        formatCurrency(
            totalValue
        );


    // ---------------------------------
    // Lista vazia
    // ---------------------------------

    if (!orders.length) {

        list.innerHTML = `

            <div
                class="
                    text-center
                    text-slate-500
                    py-10
                "
            >

                <i
                    data-lucide="clipboard-x"
                    class="
                        w-8
                        h-8
                        mx-auto
                        mb-3
                        opacity-50
                    "
                ></i>

                <p>
                    Nenhuma OS entregue neste período.
                </p>

            </div>

        `;

        modal.classList.remove("hidden");

        lucide.createIcons();

        return;

    }

    // =========================================
    // FECHAR MODAL DE OS
    // =========================================
    
    function closeOsDeliveredModal() {
    
        const modal =
            document.getElementById(
                "osDeliveredModal"
            );
    
    
        if (!modal)
            return;
    
    
        modal.classList.add(
            "hidden"
        );
    
    }


    // ---------------------------------
    // Renderizar OS
    // ---------------------------------

    list.innerHTML = "";


    orders.forEach(
        order => {

            const orderPrice =
                Number(
                    order.price || 0
                );


            list.innerHTML += `

                <div
                    class="
                        bg-[#0F1411]
                        border
                        border-[#29322C]
                        rounded-2xl
                        px-4
                        py-4
                    "
                >

                    <div
                        class="
                            flex
                            items-start
                            justify-between
                            gap-4
                        "
                    >

                        <div class="min-w-0">

                            <p
                                class="
                                    font-semibold
                                    text-white
                                "
                            >
                                OS #${String(
                                    order.os_number || 0
                                ).padStart(6, "0")}    
                            </p>


                            <p
                                class="
                                    text-sm
                                    text-slate-400
                                    mt-1
                                "
                            >
                                ${
                                    order.delivery_date
                                        ? `Entregue em ${new Date(
                                            `${order.delivery_date}T00:00:00`
                                        ).toLocaleDateString(
                                            "pt-BR"
                                        )}`
                                        : ""
                                }
                            </p>

                        </div>


                        <strong
                            class="
                                text-green-400
                                whitespace-nowrap
                            "
                        >
                            ${formatCurrency(
                                orderPrice
                            )}
                        </strong>

                    </div>

                </div>

            `;

        }
    );


    modal.classList.remove(
        "hidden"
    );


    lucide.createIcons();

}

// =========================================
// IMPRIMIR VENDA
// =========================================

function printSale(id) {

    if (!id) {

        alert(
            "Venda não encontrada."
        );

        return;

    }


    window.open(
        `../sales/print.html?id=${encodeURIComponent(id)}`,
        "_blank"
    );

}

// =========================================
// EXCLUIR VENDA
// =========================================

async function deleteSale(id) {

    if (!id) {

        alert(
            "Venda não encontrada."
        );

        return;

    }


    const confirmed =
        confirm(
            "Tem certeza que deseja excluir esta venda?"
        );


    if (!confirmed)
        return;


    try {

        await Api.deleteSale(id);


        alert(
            "Venda excluída com sucesso."
        );


        loadPerformance();
        await loadDashboard();

    }

    catch (error) {

        console.error(
            "Erro ao excluir venda:",
            error
        );


        alert(
            "Erro ao excluir a venda."
        );

    }

}

// =========================================
// Inicialização
// =========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {

        try {

            const result =
                await Bootstrap.init();


            if (result.status !== "READY") {

                window.location.href =
                    "../login/login.html";

                return;

            }


            context = result.context;
            const usage = await window.NekkoPlanUsage.load(context.company.id);
            if (usage?.plan === "baixa_demanda") {
                document.getElementById("storeFilter").closest(".w-full").classList.add("hidden");
                for (const id of ["partsCostRevenue", "osNetRevenue", "salesCost", "salesNetRevenue", "salesMargin"]) {
                    document.getElementById(id)?.closest('[class*="rounded-3xl"]')?.classList.add("hidden");
                }
            }

            setupDashboardDialogs();
            await loadStores();
            loadPerformance();
            
            await loadDashboard();


            const loading =
                document.getElementById(
                    "dashboardLoading"
                );

            if (loading) {

                loading.remove();

            }

            document
                .getElementById("salesToday")
                .addEventListener(
                    "click",
                    () => setSalesPeriod("today")
                );
            
            
            document
                .getElementById("salesWeek")
                .addEventListener(
                    "click",
                    () => setSalesPeriod("week")
                );
            
            
            document
                .getElementById("salesMonth")
                .addEventListener(
                    "click",
                    () => setSalesPeriod("month")
                );
            
            
            updateSalesFilterButtons();

            // =========================================
            // FILTROS DE OS
            // =========================================
            
            document
                .getElementById("osToday")
                .addEventListener(
                    "click",
                    () => setOsPeriod("today")
                );
            
            
            document
                .getElementById("osWeek")
                .addEventListener(
                    "click",
                    () => setOsPeriod("week")
                );
            
            
            document
                .getElementById("osMonth")
                .addEventListener(
                    "click",
                    () => setOsPeriod("month")
                );

            // =========================================
            // FILTRO DE LOJA
            // =========================================
            
            document
                .getElementById("storeFilter")
                .addEventListener(
                    "change",
                    (event) => {
            
                        storeId =
                            event.target.value;

                        loadPerformance();
                        loadDashboard();
            
                    }
                );
            
            updateOsFilterButtons();

            // =========================================
            // CLIQUE — TOTAL DE VENDAS
            // =========================================
            
            const salesCard =
                document.getElementById(
                    "salesRevenue"
                )?.closest(
                    "div.cursor-pointer"
                );
            
            
            if (salesCard) {
            
                salesCard.addEventListener(
                    "click",
                    openSalesPaymentModal
                );
            
            }

            // =========================================
            // CLIQUE — FATURAMENTO BRUTO DE OS
            // =========================================
            
            const osCard =
                document.getElementById(
                    "osRevenue"
                )?.closest(
                    "div.cursor-pointer"
                );
            
            
            if (osCard) {
            
                osCard.addEventListener(
                    "click",
                    openOsDeliveredModal
                );
            
            }

            // =========================================
            // FECHAR MODAL
            // =========================================
            
            document
                .getElementById(
                    "closeSalesPaymentModal"
                )
                ?.addEventListener(
                    "click",
                    closeSalesPaymentModal
                );

            document
                .getElementById(
                    "closeOsDeliveredModal"
                )
                ?.addEventListener(
                    "click",
                    closeOsDeliveredModal
                );

            document
                .getElementById(
                    "osDeliveredModal"
                )
                ?.addEventListener(
                    "click",
                    (event) => {
            
                        if (
                            event.target ===
                            event.currentTarget
                        ) {
            
                            closeOsDeliveredModal();
            
                        }
            
                    }
                );

            document
                .getElementById(
                    "salesPaymentModal"
                )
                ?.addEventListener(
                    "click",
                    (event) => {
            
                        if (
                            event.target.id ===
                            "salesPaymentModal"
                        ) {
            
                            closeSalesPaymentModal();
            
                        }
            
                    }
                );


            lucide.createIcons();

        }

        catch (error) {

            console.error(
                "Erro ao iniciar dashboard:",
                error
            );

            alert(error.message);

        }

    }
);

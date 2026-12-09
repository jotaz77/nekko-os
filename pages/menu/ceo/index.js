// ======================================================
// NEKKO OS
// Menu CEO — Executive Control Center
// ======================================================

let context = null;

const MONTHS = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez"
];

const MODULES = [
    {
        title: "Dashboard",
        description: "Visão geral da empresa",
        icon: "layout-dashboard",
        href: "../../dashboard/index.html"
    },
    {
        title: "Registrar Venda",
        description: "Registrar uma nova venda",
        icon: "shopping-cart",
        href: "../../sales/create.html"
    },
    {
        title: "Nova OS",
        description: "Criar uma ordem de serviço",
        icon: "clipboard-plus",
        href: "../../service-orders/create.html"
    },
    {
        title: "Orçamentos",
        description: "Solicitações recebidas das lojas",
        icon: "messages-square",
        href: "../../quotes/index.html"
    },
    {
        title: "OS Clientes",
        description: "Consultar ordens de serviço de clientes",
        icon: "clipboard-list",
        href: "../../service-orders/index.html"
    },
    {
        title: "OS Lojistas",
        description: "Ordens de serviço para lojistas",
        icon: "store",
        href: "../../dealer-service-orders/index.html"
    },
    {
        title: "Técnicos",
        description: "Cadastrar e acompanhar produtividade",
        icon: "wrench",
        href: "../../technicians/index.html"
    },
    {
        title: "Estoque",
        description: "Peças e produtos",
        icon: "package",
        href: "../../inventory/index.html"
    },
    {
        title: "Trocar Loja",
        description: "Entrar em outra unidade",
        icon: "repeat",
        action: "change-store"
    },
    {
        title: "Importar OS",
        description: "Migrar ordens de serviço de outro sistema",
        icon: "file-up",
        href: "../../import-service-orders/index.html"
    },
    {
        title: "Configurações",
        description: "Preferências do sistema",
        icon: "settings",
        href: "../../settings/index.html"
    }
];

function revealCeoMenu() {
    document.getElementById("ceoShell").inert = false;
    const intro = document.getElementById("ceoIntro");
    intro.classList.add("is-complete");
    intro.setAttribute("aria-hidden", "true");
}

document.addEventListener("DOMContentLoaded", async () => {

    try {

        const result = await Bootstrap.init();

        if (result.status !== "READY") {
            window.location.href = "../../login/login.html";
            return;
        }

        context = result.context;

        if (context.role !== Roles.CEO) {
            window.location.href = "../index.html";
            return;
        }

        renderUser(context);
        const usage = await window.NekkoPlanUsage.load(context.company.id);
        window.NekkoPlanUsage.render(usage);
        renderCeoMenu(usage?.plan);
        window.lucide?.createIcons();
        revealCeoMenu();

        const indicators = document.getElementById("ceoFinancialIndicators");
        if (usage?.plan === "baixa_demanda") {
            indicators.hidden = true;
            indicators.classList.add("hidden");
        } else {
            await loadCeoIndicators();
        }
        if (usage?.plan === "alta_demanda") await loadStoreComparison();

    }

    catch (error) {

        console.error("Erro ao iniciar menu CEO:", error);
        revealCeoMenu();

        const status = document.getElementById("chartStatus");

        if (status) {
            status.textContent = "Não foi possível carregar os indicadores.";
        }

    }

});


// ======================================================
// USUÁRIO
// ======================================================

function renderCompanyLogo(company) {
    const logo = document.getElementById("ceoCompanyLogo");
    const icon = document.getElementById("ceoCompanyIcon");
    const source = company?.logo_url?.trim();
    if (!source) return;

    logo.alt = company.name ? `Logo de ${company.name}` : "Logo da empresa";
    logo.addEventListener("load", () => {
        logo.hidden = false;
        icon.setAttribute("hidden", "");
    }, { once: true });
    logo.addEventListener("error", () => {
        logo.hidden = true;
        icon.removeAttribute("hidden");
    }, { once: true });
    logo.src = source;
}

function renderUser(ctx) {
    renderCompanyLogo(ctx.company);

    const userName = document.getElementById("userName");
    const avatar = document.getElementById("userAvatar");
    const store = document.getElementById("currentStore");

    const name =
        ctx.user?.name ||
        ctx.user?.full_name ||
        ctx.user?.email ||
        "CEO";

    if (userName) {
        userName.textContent = name;
    }

    if (avatar) {
        avatar.textContent =
            String(name).trim().charAt(0).toUpperCase() || "C";
    }

    if (store) {
        store.textContent =
            ctx.store?.name ||
            "Todas as Lojas";
    }

}


// ======================================================
// MENU CEO
// ======================================================

function renderCeoMenu(plan) {

    const grid = document.getElementById("menuGrid");

    if (!grid)
        return;

    grid.innerHTML = MODULES
        .filter(module => plan !== "baixa_demanda" ||
            !/\/(quotes|dealer-service-orders)\//.test(module.href || ""))
        .map(module => {

        const href = module.href || "#";
        const action = module.action
            ? `data-action="${module.action}"`
            : "";

        return `
            <a
                href="${href}"
                ${action}
                class="
                    ceo-card
                    menu-card
                    block
                    p-5
                    no-underline
                    text-white
                "
            >

                <div class="menu-icon mb-4">
                    <i data-lucide="${module.icon}" class="w-[18px] h-[18px]"></i>
                </div>

                <div class="text-[14px] font-extrabold">
                    ${module.title}
                </div>

                <div class="text-[11px] text-[#687379] mt-1 leading-relaxed">
                    ${module.description}
                </div>

            </a>
        `;

    }).join("");

    grid.querySelectorAll('[data-action="change-store"]')
        .forEach(button => {

            button.addEventListener("click", async event => {

                event.preventDefault();

                await changeStore();

            });

        });

}


// ======================================================
// MENU NORMAL
// ======================================================
// Mantém o acesso dos demais perfis funcionando.
// Para CEO, o layout acima é utilizado.

function renderNormalMenu() {

    const grid = document.getElementById("menuGrid");

    if (!grid)
        return;

    grid.innerHTML = MODULES
        .filter(module => plan !== "baixa_demanda" ||
            !/\/(quotes|dealer-service-orders)\//.test(module.href || ""))
        .map(module => {

        const href = module.href || "#";
        const action = module.action
            ? `data-action="${module.action}"`
            : "";

        return `
            <a
                href="${href}"
                ${action}
                class="ceo-card menu-card block p-5 text-white no-underline"
            >

                <div class="menu-icon mb-4">
                    <i data-lucide="${module.icon}" class="w-[18px] h-[18px]"></i>
                </div>

                <div class="text-[14px] font-extrabold">
                    ${module.title}
                </div>

                <div class="text-[11px] text-[#687379] mt-1">
                    ${module.description}
                </div>

            </a>
        `;

    }).join("");

    grid.querySelectorAll('[data-action="change-store"]')
        .forEach(button => {

            button.addEventListener("click", async event => {

                event.preventDefault();

                await changeStore();

            });

        });

}


// ======================================================
// TROCAR LOJA
// ======================================================

async function changeStore() {

    const currentContext = Storage.getContext();

    if (currentContext?.role === Roles.CEO) {

        window.location.href = "../../mode/index.html";
        return;

    }

    await Auth.logout();

    Storage.clear();
    sessionStorage.clear();

    window.location.href = "../../login/login.html";

}


// ======================================================
// INDICADORES
// ======================================================

async function loadCeoIndicators() {

    const year = new Date().getFullYear();

    document.getElementById("chartYear").textContent = year;

    document.getElementById("monthLabels").innerHTML =
        MONTHS.map(month => `<span>${month}</span>`).join("");

    const data = await getYearProfitData(year);

    renderProfitChart(data.months);

    renderMonthlyResult(
        data.current,
        data.previous
    );

    document.getElementById("chartStatus").textContent =
        "OS entregues + líquido de vendas";

}


// ======================================================
// BUSCAR LUCRO DO ANO
// ======================================================

async function getYearProfitData(year) {

    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);

    const previousStart = new Date(year, -1, 1);
    const previousEnd = new Date(year, 0, 1);

    const companyId = context.company.id;

    const storeId =
        context.store?.id ||
        null;


    // --------------------------------------------------
    // OS
    // --------------------------------------------------

    let osQuery = supabaseClient
        .from("service_orders")
        .select("price,status,created_at,store_id")
        .eq("company_id", companyId)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString());

    if (storeId) {
        osQuery = osQuery.eq("store_id", storeId);
    }

    const {
        data: orders,
        error: osError
    } = await osQuery;

    if (osError)
        throw osError;


    // --------------------------------------------------
    // VENDAS
    // --------------------------------------------------

    let salesQuery = supabaseClient
        .from("sales")
        .select("id,total_price,created_at,store_id")
        .eq("company_id", companyId)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString());

    if (storeId) {
        salesQuery = salesQuery.eq("store_id", storeId);
    }

    const {
        data: sales,
        error: salesError
    } = await salesQuery;

    if (salesError)
        throw salesError;


    // --------------------------------------------------
    // CUSTOS DOS ITENS
    // --------------------------------------------------

    const saleIds = (sales || []).map(sale => sale.id);

    let items = [];

    // Evita uma requisição .in() gigantesca quando existem muitas vendas.
    // O carregamento é feito em lotes menores.
    const SALE_ID_BATCH_SIZE = 50;

    for (
        let offset = 0;
        offset < saleIds.length;
        offset += SALE_ID_BATCH_SIZE
    ) {

        const batch = saleIds.slice(
            offset,
            offset + SALE_ID_BATCH_SIZE
        );

        const {
            data,
            error
        } = await supabaseClient
            .from("sale_items")
            .select("sale_id,quantity,unit_cost")
            .in("sale_id", batch);

        if (error)
            throw error;

        items.push(...(data || []));

    }


    const costsBySale = {};

    items.forEach(item => {

        const saleId = item.sale_id;

        const quantity = Number(item.quantity || 0);
        const unitCost = Number(item.unit_cost || 0);

        costsBySale[saleId] =
            (costsBySale[saleId] || 0) +
            (quantity * unitCost);

    });


    // --------------------------------------------------
    // AGREGAR
    // --------------------------------------------------

    const months = Array.from(
        { length: 12 },
        () => ({
            os: 0,
            salesNet: 0,
            total: 0
        })
    );


    (orders || []).forEach(order => {

        if (order.status !== "Entregue")
            return;

        const date = new Date(order.created_at);

        const month = date.getMonth();

        const value = Number(order.price || 0);

        months[month].os += value;
        months[month].total += value;

    });


    (sales || []).forEach(sale => {

        const date = new Date(sale.created_at);

        const month = date.getMonth();

        const revenue =
            Number(sale.total_price || 0);

        const cost =
            Number(costsBySale[sale.id] || 0);

        const net =
            revenue - cost;

        months[month].salesNet += net;
        months[month].total += net;

    });


    // --------------------------------------------------
    // MÊS ATUAL
    // --------------------------------------------------

    const now = new Date();

    const currentMonth =
        now.getMonth();

    const current =
        months[currentMonth];


    // --------------------------------------------------
    // MÊS ANTERIOR
    // --------------------------------------------------

    const previousMonth =
        currentMonth === 0
            ? 11
            : currentMonth - 1;

    let previous = months[previousMonth];

    // Janeiro compara com dezembro do ano anterior.
    if (currentMonth === 0) {

        previous =
            await getPreviousDecember(
                previousStart,
                previousEnd
            );

    }


    return {
        months,
        current,
        previous
    };

}


// ======================================================
// DEZEMBRO DO ANO ANTERIOR
// ======================================================

async function getPreviousDecember(start, end) {

    const companyId = context.company.id;

    const storeId =
        context.store?.id ||
        null;


    let osQuery = supabaseClient
        .from("service_orders")
        .select("price,status,created_at,store_id")
        .eq("company_id", companyId)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString());

    if (storeId)
        osQuery = osQuery.eq("store_id", storeId);


    let salesQuery = supabaseClient
        .from("sales")
        .select("id,total_price,created_at,store_id")
        .eq("company_id", companyId)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString());

    if (storeId)
        salesQuery = salesQuery.eq("store_id", storeId);


    const [
        { data: orders, error: osError },
        { data: sales, error: salesError }
    ] = await Promise.all([
        osQuery,
        salesQuery
    ]);

    if (osError)
        throw osError;

    if (salesError)
        throw salesError;


    const saleIds =
        (sales || []).map(sale => sale.id);

    let items = [];

    const SALE_ID_BATCH_SIZE = 50;

    for (
        let offset = 0;
        offset < saleIds.length;
        offset += SALE_ID_BATCH_SIZE
    ) {

        const batch = saleIds.slice(
            offset,
            offset + SALE_ID_BATCH_SIZE
        );

        const {
            data,
            error
        } = await supabaseClient
            .from("sale_items")
            .select("sale_id,quantity,unit_cost")
            .in("sale_id", batch);

        if (error)
            throw error;

        items.push(...(data || []));

    }


    const costsBySale = {};

    items.forEach(item => {

        costsBySale[item.sale_id] =
            (costsBySale[item.sale_id] || 0) +
            Number(item.quantity || 0) *
            Number(item.unit_cost || 0);

    });


    let total = 0;
    let os = 0;
    let salesNet = 0;


    (orders || []).forEach(order => {

        if (order.status !== "Entregue")
            return;

        const value =
            Number(order.price || 0);

        os += value;
        total += value;

    });


    (sales || []).forEach(sale => {

        const revenue =
            Number(sale.total_price || 0);

        const cost =
            Number(costsBySale[sale.id] || 0);

        const net =
            revenue - cost;

        salesNet += net;
        total += net;

    });


    return {
        os,
        salesNet,
        total
    };

}


// ======================================================
// RESULTADO MENSAL
// ======================================================

function renderMonthlyResult(current, previous) {

    const total =
        Number(current.total || 0);

    const os =
        Number(current.os || 0);

    const sales =
        Number(current.salesNet || 0);

    document.getElementById("monthlyProfit").textContent =
        formatCurrency(total);

    document.getElementById("monthlyOs").textContent =
        formatCurrency(os);

    document.getElementById("monthlySales").textContent =
        formatCurrency(sales);

    document.getElementById("monthlyTotal").textContent =
        formatCurrency(total);


    const currentValue =
        Number(current.total || 0);

    const previousValue =
        Number(previous?.total || 0);


    const delta =
        document.getElementById("monthlyDelta");


    if (!delta)
        return;


    if (previousValue === 0) {

        delta.textContent =
            "Sem base comparativa no mês anterior.";

        delta.className =
            "text-[11px] text-[#7F8A90] mt-2";

        return;

    }


    const percent =
        ((currentValue - previousValue) /
            Math.abs(previousValue)) * 100;


    const direction =
        percent >= 0
            ? "↑"
            : "↓";


    delta.textContent =
        `${direction} ${Math.abs(percent).toLocaleString(
            "pt-BR",
            {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1
            }
        )}% em relação ao mês anterior`;

    delta.className =
        percent >= 0
            ? "text-[11px] text-[#19D37B] mt-2"
            : "text-[11px] text-[#F87171] mt-2";

}


// ======================================================
// GRÁFICO
// ======================================================

let profitChartObserver;

function renderProfitChart(months) {
    const chart = document.getElementById("profitChart");
    const plot = document.getElementById("chartArea");
    const scale = document.getElementById("chartScale");
    const grid = document.getElementById("chartGrid");
    const targets = document.getElementById("chartTargets");
    const selection = document.getElementById("chartSelection");
    const guide = document.getElementById("chartGuide");
    const marker = document.getElementById("chartMarker");
    const tooltip = document.getElementById("chartTooltip");
    const monthText = tooltip.querySelector("span");
    const valueText = tooltip.querySelector("strong");
    const values = months.map(month => {
        const value = Number(month.total);
        return Number.isFinite(value) ? value : 0;
    });
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, high - low) / 3)));
    const min = Math.floor(low / step) * step;
    const max = Math.ceil(high / step) * step || (low === 0 ? 1 : 0);
    const ticks = min < 0 && max > 0 ? [max, 0, min] : [max, (min + max) / 2, min];
    const compact = new Intl.NumberFormat("pt-BR", {
        notation: "compact", maximumFractionDigits: 1
    });
    const labels = ticks.map(value => {
        const label = document.createElement("span");
        label.textContent = compact.format(value);
        return label;
    });
    scale.replaceChildren(...labels);
    scale.dataset.width = labels.reduce((longest, label) =>
        label.textContent.length > longest.length ? label.textContent : longest, "");

    let points = [];
    let activeIndex = null;

    function show(index) {
        const point = points[index];
        if (!point) return;
        activeIndex = index;
        const { x, y } = point;
        guide.setAttribute("x1", x);
        guide.setAttribute("x2", x);
        marker.setAttribute("cx", x);
        marker.setAttribute("cy", y);
        selection.setAttribute("visibility", "visible");

        monthText.textContent = MONTHS[index];
        valueText.textContent = formatCurrency(values[index]);
        tooltip.hidden = false;
        const maxLeft = Math.max(0, plot.clientWidth - tooltip.offsetWidth);
        const left = Math.min(maxLeft, Math.max(0, x - tooltip.offsetWidth / 2));
        const top = y > tooltip.offsetHeight + 12 ? y - tooltip.offsetHeight - 8 : y + 10;
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${Math.min(top, plot.clientHeight - tooltip.offsetHeight)}px`;
    }

    function clear() {
        activeIndex = null;
        selection.setAttribute("visibility", "hidden");
        tooltip.hidden = true;
    }

    function draw() {
        const width = plot.clientWidth;
        const height = plot.clientHeight;
        if (!width || !height) return;
        const pad = 10;
        const yOf = value => pad + (max - value) / (max - min) * (height - 2 * pad);
        chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
        points = values.map((value, index) => ({
            x: (index + .5) / values.length * width,
            y: yOf(value)
        }));
        grid.replaceChildren(...ticks.map((value, index) => {
            const y = yOf(value);
            labels[index].style.top = `${y}px`;
            const rule = document.createElementNS("http://www.w3.org/2000/svg", "line");
            rule.setAttribute("x1", "0");
            rule.setAttribute("x2", width);
            rule.setAttribute("y1", y);
            rule.setAttribute("y2", y);
            rule.setAttribute("class", value === 0 ? "chart-zero" : "chart-gridline");
            return rule;
        }));
        const line = points.map((point, index) => {
            if (!index) return `M ${point.x} ${point.y}`;
            const previous = points[index - 1];
            const middle = (previous.x + point.x) / 2;
            return `C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
        }).join(" ");
        const baseline = yOf(0);
        document.getElementById("profitLine").setAttribute("d", line);
        document.getElementById("profitArea").setAttribute("d",
            `${line} L ${points.at(-1).x} ${baseline} L ${points[0].x} ${baseline} Z`);
        guide.setAttribute("y1", pad);
        guide.setAttribute("y2", height - pad);
        if (activeIndex !== null) show(activeIndex);
    }

    targets.replaceChildren(...values.map((value, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", `${MONTHS[index]}: ${formatCurrency(value)}`);
        button.addEventListener("pointerenter", event => {
            if (event.pointerType !== "touch") show(index);
        });
        button.addEventListener("focus", () => show(index));
        button.addEventListener("click", () => show(index));
        button.addEventListener("blur", clear);
        button.addEventListener("keydown", event => {
            if (event.key === "Escape") clear();
        });
        return button;
    }));
    plot.onpointerleave = event => {
        if (event.pointerType !== "touch" && !targets.contains(document.activeElement)) clear();
    };
    profitChartObserver?.disconnect();
    if ("ResizeObserver" in window) {
        profitChartObserver = new ResizeObserver(draw);
        profitChartObserver.observe(plot);
    }
    draw();
}


// ======================================================
// HELPERS
// ======================================================

function formatCurrency(value) {

    return Number(value || 0).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    );

}

async function loadStoreComparison() {
    const section = document.getElementById("storeComparison");
    const status = section.querySelector("[role=status]");
    section.hidden = false;
    status.textContent = "Carregando o comparativo…";

    const { data, error } = await supabaseClient.rpc("nekko_store_comparison", { p_company: context.company.id });
    if (error || !data?.length) {
        status.textContent = error ? "Não foi possível comparar as lojas." : "Nenhuma loja ativa para comparar.";
        return;
    }

    const ordersMax = Math.max(1, ...data.map(store => Number(store.orders_created) || 0));
    const salesMax = Math.max(1, ...data.map(store => Number(store.sales_total) || 0));
    const count = new Intl.NumberFormat("pt-BR");
    section.querySelector("ul").replaceChildren(...data.map(store => {
        const item = document.createElement("li");
        item.className = "store-comparison-item";
        const name = document.createElement("h3");
        name.textContent = store.store_name;
        const orders = Number(store.orders_created) || 0;
        const sales = Number(store.sales_total) || 0;
        item.append(name,
            createStoreMetric("OS criadas", count.format(orders), orders, ordersMax),
            createStoreMetric("Vendas", formatCurrency(sales), sales, salesMax, "is-sales")
        );
        return item;
    }));
    status.textContent = "";
}

function createStoreMetric(label, amount, value, max, variant = "") {
    const metric = document.createElement("div");
    metric.className = "store-comparison-metric";
    const caption = document.createElement("span");
    caption.textContent = label;
    const total = document.createElement("strong");
    total.textContent = amount;
    const meter = document.createElement("progress");
    meter.className = `store-comparison-meter ${variant}`.trim();
    meter.max = max;
    meter.value = Math.max(0, value);
    meter.setAttribute("aria-hidden", "true");
    metric.append(caption, total, meter);
    return metric;
}

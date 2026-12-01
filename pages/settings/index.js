// =========================================
// NEKKO OS
// Configurações
//TENHO QUE AJUSTAR UNS BAGUIU
// =========================================

let appContext = null;
let company = null;
let stores = [];
let permissions = [];
let employees = [];

// Logo da empresa (estado temporário do modal)
let pendingCompanyLogoFile = null;
let removeCompanyLogo = false;
const COMPANY_LOGO_BUCKET = "nekko-logos";


// =========================================
// INICIALIZAÇÃO
// =========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {

        try {

            // ---------------------------------
            // Contexto
            // ---------------------------------

            const result =
                await Bootstrap.init();


            if (
                result.status !== "READY"
            ) {

                window.location.href =
                    "../login/login.html";

                return;

            }


            appContext =
                result.context;


            // ---------------------------------
            // Garantir CEO
            // ---------------------------------

            if (
                appContext.role !==
                Roles.CEO
            ) {

                alert(
                    "Acesso permitido somente ao CEO."
                );

                window.location.href =
                    "../menu/index.html";

                return;

            }


            // ---------------------------------
            // Carregar lojas
            // ---------------------------------

            stores =
                await Api.getStores(
                    appContext.company.id
                );

            // ---------------------------------
            // Carregar empresa
            // ---------------------------------
            
            company =
                await Api.getCompany(
                    appContext.company.id
                );

            // ---------------------------------
            // Assinatura da empresa
            // ---------------------------------
            await loadCompanySubscription();

            const reconcileSubscriptionButton = document.getElementById("reconcileSubscriptionButton");
            if (reconcileSubscriptionButton) {
                reconcileSubscriptionButton.addEventListener("click", reconcileCompanySubscription);
            }
            void reconcilePendingTestSubscription();


            // ---------------------------------
            // Carregar permissões
            // ---------------------------------

            const {
                data,
                error
            } =
                await supabaseClient
                    .from("permissions")
                    .select(
                        "id, code, name, category"
                    )
                    .eq(
                        "active",
                        true
                    )
                    .order(
                        "category"
                    )
                    .order(
                        "name"
                    );


            if (error)
                throw error;


            permissions =
                data || [];

            // ---------------------------------
            // Funcionários
            // ---------------------------------
            
            setupCustomerRegistration();
            const employeeToggle = document.getElementById("toggleEmployees");
            employeeToggle.addEventListener("click", () => {
                const list = document.getElementById("employeesContainer");
                list.hidden = !list.hidden;
                employeeToggle.setAttribute("aria-expanded", String(!list.hidden));
                employeeToggle.querySelector("span").textContent = list.hidden ? "Mostrar funcionários" : "Recolher funcionários";
                if (list.hidden) document.querySelector("[data-employee-actions-menu]")?.dismiss();
            });
            await loadEmployees();


            // ---------------------------------
            // Botão
            // ---------------------------------

            const registerButton =
                document.getElementById(
                    "registerEmployeeButton"
                );
            
            if (registerButton) {
            
                registerButton.addEventListener(
                    "click",
                    openEmployeeModal
                );
            
            }
            
            
            const editCompanyButton =
                document.getElementById(
                    "editCompanyButton"
                );
            
            if (editCompanyButton) {
            
                editCompanyButton.addEventListener(
                    "click",
                    openCompanyModal
                );
            
            }
            
            
            const editStoresButton =
                document.getElementById(
                    "editStoresButton"
                );
            
            if (editStoresButton) {
            
                editStoresButton.addEventListener(
                    "click",
                    openStoresModal
                );
            
            }
            
            
            const companyForm =
                document.getElementById(
                    "companyForm"
                );
            
            if (companyForm) {
            
                companyForm.addEventListener(
                    "submit",
                    saveCompany
                );
            
            }

            const companyLogoInput =
                document.getElementById("companyLogoInput");

            if (companyLogoInput) {
                companyLogoInput.addEventListener(
                    "change",
                    handleCompanyLogoSelection
                );
            }

            const removeCompanyLogoButton =
                document.getElementById("removeCompanyLogoButton");

            if (removeCompanyLogoButton) {
                removeCompanyLogoButton.addEventListener(
                    "click",
                    markCompanyLogoForRemoval
                );
            }

            // =========================================
            // FECHAMENTO DOS MODAIS
            // =========================================
            
            // Botão X do modal da empresa
            const closeCompanyButton =
                document.getElementById(
                    "closeCompanyModalButton"
                );
            
            if (closeCompanyButton) {
            
                closeCompanyButton.addEventListener(
                    "click",
                    closeCompanyModal
                );
            
            }
            
            
            // Botão X do modal de lojas
            const closeStoresButton =
                document.getElementById(
                    "closeStoresModalButton"
                );
            
            if (closeStoresButton) {
            
                closeStoresButton.addEventListener(
                    "click",
                    closeStoresModal
                );
            
            }

            // Botão cancelar do modal da empresa
            const cancelCompanyButton =
                document.getElementById(
                    "cancelCompanyButton"
                );
            
            if (cancelCompanyButton) {
            
                cancelCompanyButton.addEventListener(
                    "click",
                    closeCompanyModal
                );
            
            }

            // =========================================
            // FECHAR AO CLICAR FORA DO MODAL
            // =========================================
            
            // Modal da empresa
            const companyModal =
                document.getElementById(
                    "companyModal"
                );
            
            if (companyModal) {
            
                companyModal.addEventListener(
                    "click",
                    event => {
            
                        // Fecha somente se clicar no fundo
                        if (
                            event.target ===
                            companyModal
                        ) {
            
                            closeCompanyModal();
            
                        }
            
                    }
                );
            
            }
            
            
            // Modal de lojas
            const storesModal =
                document.getElementById(
                    "storesModal"
                );
            
            if (storesModal) {
            
                storesModal.addEventListener(
                    "click",
                    event => {
            
                        // Fecha somente se clicar no fundo
                        if (
                            event.target ===
                            storesModal
                        ) {
            
                            closeStoresModal();
            
                        }
            
                    }
                );
            
            }


        }
        catch (error) {

            console.error(
                "Erro ao iniciar configurações:",
                error
            );

            alert(
                error.message
            );

        }

    }
);

// =========================================
// CARREGAR FUNCIONÁRIOS
// =========================================

async function loadEmployees() {

    const container =
        document.getElementById(
            "employeesContainer"
        );

    try {

        container.innerHTML = `
            <div
                class="
                    rounded-2xl
                    border
                    border-[#29322C]
                    bg-[#0D120E]
                    p-8
                    text-center
                    text-slate-500
                "
            >
                Carregando funcionários...
            </div>
        `;


        const {
            data,
            error
        } =
            await supabaseClient
                .from("company_members")
                .select(`
                    id,
                    profile_id,
                    role,
                    active,
                    store_id,
                    category,
                    created_at,
                    profiles (
                        full_name
                    ),
                    stores (
                        name
                    ),
                    company_member_permissions (
                        permission_id,
                        permissions (
                            code
                        )
                    )
                `)
                .eq(
                    "company_id",
                    appContext.company.id
                )
                .is("archived_at", null)
                .neq(
                    "role",
                    "CEO"
                )
                .order(
                    "created_at",
                    {
                        ascending: false
                    }
                );


        if (error)
            throw error;


        employees = (data || []).map(employee => {
            const profile = Array.isArray(employee.profiles)
                ? employee.profiles[0]
                : employee.profiles;
            return {
                ...employee,
                profiles: profile || { full_name: employee.full_name || "" },
                stores: Array.isArray(employee.stores) ? employee.stores[0] : employee.stores
            };
        });

        renderEmployees();


    }
    catch (error) {

        console.error(
            "Erro ao carregar funcionários:",
            error
        );


        container.innerHTML = `
            <div
                class="
                    rounded-2xl
                    border
                    border-red-500/10
                    bg-red-500/5
                    p-8
                    text-center
                "
            >
                <p
                    class="
                        text-red-400
                        font-medium
                    "
                >
                    Não foi possível carregar
                    os funcionários.
                </p>

                <p
                    class="
                        text-sm
                        text-slate-500
                        mt-2
                    "
                >
                    ${error.message}
                </p>
            </div>
        `;

    }

}

// =========================================
// RENDERIZAR FUNCIONÁRIOS
// =========================================

function renderEmployees() {

    const container =
        document.getElementById(
            "employeesContainer"
        );


    if (
        !employees ||
        employees.length === 0
    ) {

        container.innerHTML = `
            <div
                class="
                    rounded-2xl
                    border
                    border-dashed
                    border-[#29322C]
                    bg-[#0D120E]
                    p-8
                    md:p-10
                    text-center
                "
            >

                <div
                    class="
                        w-14
                        h-14
                        mx-auto
                        rounded-2xl
                        bg-[#141A16]
                        border
                        border-[#29322C]
                        flex
                        items-center
                        justify-center
                        text-slate-500
                        mb-5
                    "
                >

                    <i
                        data-lucide="users-round"
                        class="w-6 h-6"
                    ></i>

                </div>


                <h4
                    class="
                        text-xl
                        font-semibold
                    "
                >
                    Nenhum funcionário cadastrado
                </h4>


                <p
                    class="
                        text-slate-500
                        mt-2
                    "
                >
                    Cadastre o primeiro funcionário
                    da empresa.
                </p>

            </div>
        `;


        lucide.createIcons();

        return;

    }


    container.innerHTML = "";


    employees.forEach(
        employee => {

            const card =
                document.createElement(
                    "div"
                );


            card.className = `
                rounded-2xl
                border
                border-[#29322C]
                bg-[#0D120E]
                p-5
                md:p-6
                transition-all
                duration-200
                hover:border-[#3A463E]
                hover:bg-[#101610]
            `;


            const fullName =
                employee.profiles?.full_name ||
                employee.full_name ||
                employee.name ||
                "Nome não disponível";


            const storeName =
                employee.stores
                    ?.name ||
                "Sem loja";


            const category =
                employee.category ||
                employee.role ||
                "Funcionário";


            const active =
                employee.active;


            const createdAt =
                employee.created_at
                    ? new Date(
                        employee.created_at
                    ).toLocaleDateString(
                        "pt-BR"
                    )
                    : "—";


            card.innerHTML = `

                <div
                    class="
                        flex
                        flex-col
                        xl:flex-row
                        xl:items-center
                        xl:justify-between
                        gap-5
                    "
                >

                    <!-- IDENTIDADE -->

                    <div
                        class="
                            flex
                            items-center
                            gap-4
                            min-w-0
                        "
                    >

                        <div
                            class="
                                w-12
                                h-12
                                rounded-2xl
                                bg-green-500/10
                                border
                                border-green-500/10
                                flex
                                items-center
                                justify-center
                                text-green-400
                                shrink-0
                            "
                        >

                            <i
                                data-lucide="user-round"
                                class="w-5 h-5"
                            ></i>

                        </div>


                        <div
                            class="min-w-0"
                        >

                            <h4
                                class="
                                    font-semibold
                                    text-white
                                    truncate
                                "
                            >
                                ${fullName}
                            </h4>


                            <div
                                class="
                                    flex
                                    flex-wrap
                                    items-center
                                    gap-2
                                    mt-1.5
                                "
                            >

                                <span
                                    class="
                                        text-xs
                                        text-slate-400
                                    "
                                >
                                    ${category}
                                </span>


                                <span
                                    class="
                                        text-slate-700
                                    "
                                >
                                    •
                                </span>


                                <span
                                    class="
                                        inline-flex
                                        items-center
                                        gap-1.5
                                        text-xs
                                        text-slate-500
                                    "
                                >

                                    <i
                                        data-lucide="store"
                                        class="w-3.5 h-3.5"
                                    ></i>

                                    ${storeName}

                                </span>

                            </div>

                        </div>

                    </div>


                    <!-- INFORMAÇÕES -->

                    <div
                        class="
                            flex
                            flex-wrap
                            items-center
                            gap-x-6
                            gap-y-3
                            text-sm
                        "
                    >

                        <div>

                            <p
                                class="
                                    text-xs
                                    text-slate-600
                                    mb-1
                                "
                            >
                                Cadastro
                            </p>

                            <p
                                class="
                                    text-slate-400
                                "
                            >
                                ${createdAt}
                            </p>

                        </div>


                        <div>

                            <p
                                class="
                                    text-xs
                                    text-slate-600
                                    mb-1
                                "
                            >
                                Permissões
                            </p>

                            <p
                                class="
                                    text-slate-400
                                "
                                data-permission-count
                                data-member-id="${employee.id}"
                            >
                                —
                            </p>

                        </div>


                        <div>

                            <p
                                class="
                                    text-xs
                                    text-slate-600
                                    mb-1
                                "
                            >
                                Status
                            </p>

                            <span
                                class="
                                    inline-flex
                                    items-center
                                    gap-2
                                    px-3
                                    py-1.5
                                    rounded-xl
                                    text-xs
                                    ${
                                        active
                                            ? "bg-green-500/10 text-green-400"
                                            : "bg-red-500/10 text-red-400"
                                    }
                                "
                            >

                                <span
                                    class="
                                        w-1.5
                                        h-1.5
                                        rounded-full
                                        ${
                                            active
                                                ? "bg-green-400"
                                                : "bg-red-400"
                                        }
                                    "
                                ></span>

                                ${
                                    active
                                        ? "Ativo"
                                        : "Inativo"
                                }

                            </span>

                        </div>

                    </div>


                    <!-- AÇÕES -->

                    <div
                        class="
                            relative
                            flex
                            items-center
                            gap-2
                            shrink-0
                        "
                    >

                        <button
                            type="button"
                            class="
                                h-10
                                px-4
                                rounded-xl
                                border
                                border-[#29322C]
                                bg-[#141A16]
                                text-sm
                                text-slate-300
                                hover:text-white
                                hover:border-green-500/30
                                transition
                            "
                            data-action="edit"
                            data-member-id="${employee.id}"
                        >

                            <i
                                data-lucide="pencil"
                                class="w-4 h-4 inline-block mr-1.5"
                            ></i>

                            Editar

                        </button>


                        <button
                            type="button"
                            class="
                                w-10
                                h-10
                                rounded-xl
                                border
                                border-[#29322C]
                                bg-[#141A16]
                                text-slate-400
                                hover:text-white
                                hover:border-green-500/30
                                transition
                            "
                            title="Mais ações"
                            data-action="menu"
                            aria-label="Ações do funcionário"
                            aria-expanded="false"
                            data-member-id="${employee.id}"
                        >

                            <i
                                data-lucide="more-horizontal"
                                class="w-5 h-5"
                            ></i>

                        </button>

                    </div>

                </div>

            `;


            container.appendChild(
                card
            );

        }
    );


        lucide.createIcons();


    // ---------------------------------
    // Botão Editar
    // ---------------------------------

    container
        .querySelectorAll(
            '[data-action="edit"]'
        )
        .forEach(
            button => {

                button.addEventListener(
                    "click",
                    () => {

                        const memberId =
                            button.dataset.memberId;

                        openEditEmployeeModal(
                            memberId
                        );

                    }
                );

            }
        );

    // ---------------------------------
    // Menu de ações (três pontos)
    // ---------------------------------
    document.querySelector("[data-employee-actions-menu]")?.dismiss();
    container.querySelectorAll('[data-action="menu"]').forEach(button => {
        button.addEventListener("click", event => {
            event.stopPropagation();
            const existing = document.querySelector("[data-employee-actions-menu]");
            const sameButton = button.getAttribute("aria-expanded") === "true";
            existing?.dismiss();
            if (sameButton) return;

            const member = employees.find(item => item.id === button.dataset.memberId);
            if (!member) return;
            const menu = document.createElement("div");
            menu.setAttribute("data-employee-actions-menu", "true");
            menu.className = "rounded-xl border border-[#29322C] bg-[#101510] p-1.5 shadow-2xl";
            menu.innerHTML = `
                <button type="button" data-menu-action="edit" class="w-full rounded-lg px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-[#1B241D] hover:text-white">Editar funcionário</button>
                <button type="button" data-menu-action="toggle" class="w-full rounded-lg px-3 py-2.5 text-left text-sm ${member.active ? 'text-red-300 hover:bg-red-500/10' : 'text-green-300 hover:bg-green-500/10'}">${member.active ? 'Desativar funcionário' : 'Ativar funcionário'}</button>
                <button type="button" data-menu-action="archive" class="w-full rounded-lg px-3 py-2.5 text-left text-sm text-red-300 hover:bg-red-500/10">Excluir funcionário</button>
            `;
            document.body.appendChild(menu);
            const listeners = new AbortController();
            const options = { signal: listeners.signal };
            menu.dismiss = () => {
                listeners.abort();
                button.setAttribute("aria-expanded", "false");
                menu.remove();
            };
            button.setAttribute("aria-expanded", "true");
            const anchor = button.getBoundingClientRect();
            const width = menu.offsetWidth;
            const height = menu.offsetHeight;
            const below = anchor.bottom + 6;
            const top = below + height <= window.innerHeight - 8 ? below : anchor.top - height - 6;
            menu.style.top = `${Math.max(8, top)}px`;
            menu.style.left = `${Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8))}px`;
            document.addEventListener("click", click => {
                if (!menu.contains(click.target) && !button.contains(click.target)) menu.dismiss();
            }, options);
            document.addEventListener("keydown", key => {
                if (key.key === "Escape") {
                    menu.dismiss();
                    button.focus();
                }
            }, options);
            window.addEventListener("resize", menu.dismiss, options);
            window.addEventListener("scroll", menu.dismiss, { ...options, capture: true });
            menu.querySelector("button").focus({ preventScroll: true });

            menu.querySelector('[data-menu-action="edit"]').addEventListener("click", () => {
                menu.dismiss();
                openEditEmployeeModal(member.id);
            });
            menu.querySelector('[data-menu-action="archive"]').addEventListener("click", async event => {
                if (!confirm("Excluir este funcionário da lista e revogar o acesso à empresa?")) return;
                event.currentTarget.disabled = true;
                menu.dismiss();
                const { error } = await supabaseClient.rpc("archive_company_employee", { p_member_id: member.id });
                if (error) {
                    alert("Não foi possível excluir o funcionário.");
                    return;
                }
                await loadEmployees();
            });
            menu.querySelector('[data-menu-action="toggle"]').addEventListener("click", async () => {
                menu.dismiss();
                const nextActive = !member.active;
                const verb = nextActive ? "ativar" : "desativar";
                if (!confirm(`Deseja realmente ${verb} ${member.profiles?.full_name || "este funcionário"}?`)) return;
                try {
                    const permissionCodes = (member.company_member_permissions || [])
                        .map(item => item.permissions?.code)
                        .filter(Boolean);
                    const { data, error } = await supabaseClient.functions.invoke("update-employee", {
                        body: {
                            member_id: member.id,
                            full_name: member.profiles?.full_name || member.full_name || member.name || "",
                            store_id: member.store_id,
                            role: member.role,
                            category: member.category || ({ MANAGER: "Gerente", EMPLOYEE: "Funcionário", TECHNICIAN: "Técnico" }[member.role] || "Funcionário"),
                            active: nextActive,
                            permissions: permissionCodes
                        }
                    });
                    if (error) throw error;
                    if (!data?.success) throw new Error(data?.error || "Não foi possível alterar o status.");
                    member.active = nextActive;
                    renderEmployees();
                } catch (err) {
                    console.error("Erro ao alterar status do funcionário:", err);
                    alert(err?.message || "Não foi possível alterar o status do funcionário.");
                }
            });
        });
    });


}

// =========================================
// MODAL DE EDIÇÃO
// =========================================

function openEditEmployeeModal(
    memberId
) {

    const employee =
        employees.find(
            employee =>
                employee.id === memberId
        );


    if (!employee) {

        console.error(
            "Funcionário não encontrado:",
            memberId
        );

        return;

    }


    const oldModal =
        document.getElementById(
            "employeeModal"
        );


    if (oldModal)
        oldModal.remove();


    const modal =
        document.createElement(
            "div"
        );


    modal.id =
        "employeeModal";


    modal.className = `
        fixed
        inset-0
        z-[100]
        bg-black/70
        backdrop-blur-sm
        flex
        items-center
        justify-center
        p-4
    `;


    const fullName =
        employee.profiles?.full_name ||
        employee.full_name ||
        employee.name ||
        "";


    modal.innerHTML = `

        <div
            class="
                w-full
                max-w-3xl
                max-h-[92vh]
                overflow-hidden
                bg-[#101510]
                border
                border-[#29322C]
                rounded-[28px]
                shadow-2xl
                flex
                flex-col
            "
        >

            <!-- HEADER -->

            <div
                class="
                    px-6
                    md:px-8
                    py-6
                    border-b
                    border-[#222B25]
                    flex
                    items-center
                    justify-between
                    gap-4
                "
            >

                <div>

                    <p
                        class="
                            text-xs
                            uppercase
                            tracking-[0.18em]
                            text-green-400
                            font-medium
                        "
                    >
                        Equipe
                    </p>

                    <h2
                        class="
                            text-2xl
                            font-bold
                            mt-1
                        "
                    >
                        Editar funcionário
                    </h2>

                    <p
                        class="
                            text-sm
                            text-slate-500
                            mt-1
                        "
                    >
                        Atualize os dados administrativos.
                    </p>

                </div>


                <button
                    type="button"
                    id="closeEditEmployeeModal"
                    class="
                        w-10
                        h-10
                        rounded-xl
                        border
                        border-[#29322C]
                        bg-[#141A16]
                        text-slate-400
                        hover:text-white
                        hover:border-red-500/30
                        transition
                        flex
                        items-center
                        justify-center
                    "
                >

                    <i
                        data-lucide="x"
                        class="w-5 h-5"
                    ></i>

                </button>

            </div>


            <!-- FORM -->

            <form
                id="editEmployeeForm"
                class="
                    flex-1
                    overflow-y-auto
                    p-6
                    md:p-8
                    space-y-6
                "
            >

                <!-- NOME -->

                <div>

                    <label
                        class="
                            block
                            text-sm
                            text-slate-300
                            mb-2
                        "
                    >
                        Nome completo
                    </label>

                    <input
                        id="editEmployeeName"
                        type="text"
                        value="${fullName}"
                        required
                        class="
                            w-full
                            bg-[#0D120E]
                            border
                            border-[#29322C]
                            rounded-2xl
                            px-4
                            py-3.5
                            text-white
                            outline-none
                            focus:border-green-500/60
                            focus:ring-4
                            focus:ring-green-500/5
                        "
                    >

                </div>


                <!-- LOJA -->

                <div>

                    <label
                        class="
                            block
                            text-sm
                            text-slate-300
                            mb-2
                        "
                    >
                        Loja
                    </label>

                    <select
                        id="editEmployeeStore"
                        required
                        class="
                            w-full
                            bg-[#0D120E]
                            border
                            border-[#29322C]
                            rounded-2xl
                            px-4
                            py-3.5
                            text-white
                            outline-none
                            focus:border-green-500/60
                        "
                    >

                        <option value="">
                            Selecione a loja
                        </option>

                    </select>

                </div>


                <!-- CATEGORIA -->

                <div>

                    <label
                        class="
                            block
                            text-sm
                            text-slate-300
                            mb-2
                        "
                    >
                        Categoria
                    </label>

                    <select
                        id="editEmployeeCategory"
                        required
                        class="
                            w-full
                            bg-[#0D120E]
                            border
                            border-[#29322C]
                            rounded-2xl
                            px-4
                            py-3.5
                            text-white
                            outline-none
                            focus:border-green-500/60
                        "
                    >

                        <option value="">
                            Selecione a categoria
                        </option>

                        <option
                            value="MANAGER"
                        >
                            Gerente
                        </option>

                        <option
                            value="EMPLOYEE"
                        >
                            Funcionário
                        </option>

                        <option
                            value="TECHNICIAN"
                        >
                            Técnico
                        </option>

                    </select>

                </div>


                <!-- STATUS -->

                <div>

                    <label
                        class="
                            block
                            text-sm
                            text-slate-300
                            mb-2
                        "
                    >
                        Status
                    </label>

                    <select
                        id="editEmployeeStatus"
                        required
                        class="
                            w-full
                            bg-[#0D120E]
                            border
                            border-[#29322C]
                            rounded-2xl
                            px-4
                            py-3.5
                            text-white
                            outline-none
                            focus:border-green-500/60
                        "
                    >

                        <option value="true">
                            Ativo
                        </option>

                        <option value="false">
                            Inativo
                        </option>

                    </select>

                </div>


                <!-- MENSAGEM -->

                <section class="space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div>
                            <h3 class="font-semibold text-white">Permissões de acesso</h3>
                            <p class="text-sm text-slate-500 mt-1">Defina quais recursos este funcionário poderá utilizar.</p>
                        </div>
                        <span id="editPermissionCounter" class="text-xs text-green-400 whitespace-nowrap">0 permissões selecionadas</span>
                    </div>
                    <div id="editPermissionsContainer" class="space-y-3"></div>
                </section>

                <div
                    id="editEmployeeMessage"
                    class="
                        hidden
                        rounded-2xl
                        px-4
                        py-3
                        text-sm
                    "
                ></div>

            </form>


            <!-- FOOTER -->

            <div
                class="
                    px-6
                    md:px-8
                    py-5
                    border-t
                    border-[#222B25]
                    flex
                    flex-col-reverse
                    sm:flex-row
                    sm:justify-end
                    gap-3
                "
            >

                <button
                    type="button"
                    id="cancelEditEmployeeButton"
                    class="
                        px-5
                        py-3
                        rounded-2xl
                        border
                        border-[#29322C]
                        bg-[#141A16]
                        text-slate-300
                        hover:text-white
                        transition
                    "
                >
                    Cancelar
                </button>


                <button
                    type="submit"
                    form="editEmployeeForm"
                    id="saveEditEmployeeButton"
                    class="
                        px-6
                        py-3
                        rounded-2xl
                        bg-green-500
                        text-black
                        font-semibold
                        hover:bg-green-400
                        transition
                        inline-flex
                        items-center
                        justify-center
                        gap-2
                    "
                >

                    <i
                        data-lucide="save"
                        class="w-5 h-5"
                    ></i>

                    Salvar alterações

                </button>

            </div>

        </div>

    `;


    document.body.appendChild(
        modal
    );


    const selectedPermissionCodes =
        (employee.company_member_permissions || [])
            .map(item => item.permissions?.code)
            .filter(Boolean);

    populateEditPermissions(selectedPermissionCodes);


    // ---------------------------------
    // Preencher lojas
    // ---------------------------------

    const storeSelect =
        document.getElementById(
            "editEmployeeStore"
        );


    stores.forEach(
        store => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                store.id;

            option.textContent =
                store.name;

            if (
                store.id ===
                employee.store_id
            ) {

                option.selected =
                    true;

            }

            storeSelect.appendChild(
                option
            );

        }
    );


    // ---------------------------------
    // Categoria
    // ---------------------------------

    document
        .getElementById(
            "editEmployeeCategory"
        )
        .value =
        employee.role ||
        "";


    // ---------------------------------
    // Status
    // ---------------------------------

    document
        .getElementById(
            "editEmployeeStatus"
        )
        .value =
        String(
            employee.active
        );


    // ---------------------------------
    // Fechar
    // ---------------------------------

    document
        .getElementById(
            "closeEditEmployeeModal"
        )
        .addEventListener(
            "click",
            closeEmployeeModal
        );


    document
        .getElementById(
            "cancelEditEmployeeButton"
        )
        .addEventListener(
            "click",
            closeEmployeeModal
        );


    // ---------------------------------
    // Submit
    // ---------------------------------

    document
        .getElementById(
            "editEmployeeForm"
        )
        .addEventListener(
            "submit",
            async event => {
    
                event.preventDefault();
    
    
                const button =
                    document.getElementById(
                        "saveEditEmployeeButton"
                    );
    
    
                const nameInput =
                    document.getElementById(
                        "editEmployeeName"
                    );
    
    
                const storeInput =
                    document.getElementById(
                        "editEmployeeStore"
                    );
    
    
                const categoryInput =
                    document.getElementById(
                        "editEmployeeCategory"
                    );
    
    
                const statusInput =
                    document.getElementById(
                        "editEmployeeStatus"
                    );
    
    
                const fullName =
                    nameInput.value.trim();
    
    
                const storeId =
                    storeInput.value;
    
    
                const role =
                    categoryInput.value;
    
    
                const active =
                    statusInput.value ===
                    "true";
    
    
                if (!fullName) {
    
                    showEditEmployeeMessage(
                        "Informe o nome completo.",
                        "error"
                    );
    
                    return;
    
                }
    
    
                if (!storeId) {
    
                    showEditEmployeeMessage(
                        "Selecione a loja.",
                        "error"
                    );
    
                    return;
    
                }
    
    
                if (!role) {
    
                    showEditEmployeeMessage(
                        "Selecione a categoria.",
                        "error"
                    );
    
                    return;
    
                }
    
    
                button.disabled =
                    true;
    
    
                button.innerHTML = `
                    <i
                        data-lucide="loader-circle"
                        class="w-5 h-5 animate-spin"
                    ></i>
    
                    Salvando...
                `;
    
    
                lucide.createIcons();
    
    
                try {
    
                    const {
                        data,
                        error
                    } =
                        await supabaseClient
                            .functions
                            .invoke(
                                "update-employee",
                                {
                                    body: {
    
                                        member_id:
                                            employee.id,
    
                                        full_name:
                                            fullName,
    
                                        store_id:
                                            storeId,
    
                                        role,
    
                                        category:
                                            categoryInput
                                                .selectedOptions[0]
                                                ?.textContent
                                                .trim() ||
                                            "",

                                        active,

                                        permissions: Array.from(
                                            document.querySelectorAll(
                                                "#editPermissionsContainer .edit-permission-checkbox:checked"
                                            )
                                        ).map(checkbox => checkbox.value)

                                    }
                                }
                            );
    
    
                    if (error)
                        throw error;
    
    
                    if (
                        !data ||
                        !data.success
                    ) {
    
                        throw new Error(
                            data?.error ||
                            "Não foi possível salvar as alterações."
                        );
    
                    }
    
    
                    showEditEmployeeMessage(
                        "Funcionário atualizado com sucesso!",
                        "success"
                    );
    
    
                    // ---------------------------------
                    // Atualizar lista local
                    // ---------------------------------
    
                    employee.profiles =
                        employee.profiles ||
                        {};
    
    
                    employee.profiles.full_name =
                        fullName;
    
    
                    employee.store_id =
                        storeId;
    
    
                    employee.role =
                        role;
    
    
                    employee.category =
                        categoryInput
                            .selectedOptions[0]
                            ?.textContent
                            .trim() ||
                        "";
    
    
                    employee.active =
                        active;
    
    
                    const selectedStore =
                        stores.find(
                            store =>
                                store.id ===
                                storeId
                        );
    
    
                    employee.stores =
                        selectedStore
                            ? {
                                name:
                                    selectedStore.name
                            }
                            : {
                                name:
                                    "Sem loja"
                            };
    
    
                    renderEmployees();
    
    
                    setTimeout(
                        closeEmployeeModal,
                        900
                    );
    
                }
    
                catch (error) {
    
                    console.error(
                        "Erro ao editar funcionário:",
                        error
                    );
    
    
                    let realError =
                        error?.message ||
                        "Erro ao salvar alterações.";
    
    
                    try {
    
                        if (
                            error?.context &&
                            typeof
                                error.context.json ===
                                "function"
                        ) {
    
                            const response =
                                await error.context.json();
    
    
                            console.error(
                                "RESPOSTA DA EDGE FUNCTION:",
                                response
                            );
    
    
                            realError =
                                response?.error ||
                                realError;
    
                        }
    
                    }
    
                    catch (readError) {
    
                        console.error(
                            "Não foi possível ler a resposta da Edge Function:",
                            readError
                        );
    
                    }
    
    
                    showEditEmployeeMessage(
                        realError,
                        "error"
                    );
    
                }
    
    
                finally {
    
                    button.disabled =
                        false;
    
    
                    button.innerHTML = `
                        <i
                            data-lucide="save"
                            class="w-5 h-5"
                        ></i>
    
                        Salvar alterações
                    `;
    
    
                    lucide.createIcons();
    
                }
    
            }
        );
    }

// =========================================
// PERMISSÕES — EDIÇÃO DE FUNCIONÁRIO
// =========================================

function populateEditPermissions(selectedCodes = []) {
    const container = document.getElementById("editPermissionsContainer");
    if (!container) return;
    container.innerHTML = "";
    const selected = new Set(selectedCodes);
    const grouped = {};

    permissions.forEach(permission => {
        if (!grouped[permission.category]) grouped[permission.category] = [];
        grouped[permission.category].push(permission);
    });

    Object.entries(grouped).forEach(([category, items]) => {
        const wrapper = document.createElement("div");
        wrapper.className = "rounded-2xl border border-[#29322C] bg-[#0D120E] overflow-hidden";
        wrapper.innerHTML = `
            <div class="px-4 py-3 border-b border-[#222B25] flex items-center justify-between gap-3">
                <div><h4 class="font-medium text-slate-200"></h4><p class="text-xs text-slate-600 mt-0.5">${items.length} permissões</p></div>
                <button type="button" class="edit-select-all-permissions text-xs text-green-400 hover:text-green-300">Selecionar todas</button>
            </div>
            <div class="p-3 space-y-1 edit-permission-items"></div>
        `;
        wrapper.querySelector("h4").textContent = category;
        const itemsContainer = wrapper.querySelector(".edit-permission-items");

        items.forEach(permission => {
            const label = document.createElement("label");
            label.className = "flex items-center gap-3 p-3 rounded-xl hover:bg-[#141A16] cursor-pointer transition";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "edit-permission-checkbox accent-green-500 w-4 h-4";
            checkbox.value = permission.code;
            checkbox.checked = selected.has(permission.code);
            const labelText = document.createElement("span");
            labelText.className = "text-sm text-slate-300";
            labelText.textContent = permission.name;
            label.append(checkbox, labelText);
            itemsContainer.appendChild(label);
        });

        wrapper.querySelector(".edit-select-all-permissions").addEventListener("click", () => {
            const checkboxes = Array.from(wrapper.querySelectorAll(".edit-permission-checkbox"));
            const shouldSelect = checkboxes.some(checkbox => !checkbox.checked);
            checkboxes.forEach(checkbox => { checkbox.checked = shouldSelect; });
            updateEditPermissionCounter();
        });
        container.appendChild(wrapper);
    });

    container.addEventListener("change", event => {
        if (event.target.classList.contains("edit-permission-checkbox")) updateEditPermissionCounter();
    });
    updateEditPermissionCounter();
}

function updateEditPermissionCounter() {
    const counter = document.getElementById("editPermissionCounter");
    if (!counter) return;
    const count = document.querySelectorAll("#editPermissionsContainer .edit-permission-checkbox:checked").length;
    counter.textContent = `${count} ${count === 1 ? "permissão selecionada" : "permissões selecionadas"}`;
}


// =========================================
// MENSAGEM — EDIÇÃO
// =========================================

function showEditEmployeeMessage(
    text,
    type = "error"
) {

    const message =
        document.getElementById(
            "editEmployeeMessage"
        );


    if (!message)
        return;


    message.className = `
        rounded-2xl
        px-4
        py-3
        text-sm
        ${
            type === "success"
                ? "bg-green-500/10 text-green-400 border border-green-500/20"
                : "bg-red-500/10 text-red-400 border border-red-500/20"
        }
    `;


    message.textContent =
        text;


    message.classList.remove(
        "hidden"
    );

}

// =========================================
// MODAL
// =========================================

function openEmployeeModal() {

    const oldModal =
        document.getElementById(
            "employeeModal"
        );


    if (oldModal)
        oldModal.remove();


    const modal =
        document.createElement(
            "div"
        );


    modal.id =
        "employeeModal";


    modal.className = `
        fixed
        inset-0
        z-[100]
        bg-black/70
        backdrop-blur-sm
        flex
        items-center
        justify-center
        p-4
    `;


    modal.innerHTML = `

        <div
            class="
                w-full
                max-w-5xl
                max-h-[92vh]
                overflow-hidden
                bg-[#101510]
                border
                border-[#29322C]
                rounded-[28px]
                shadow-2xl
                flex
                flex-col
            "
        >

            <!-- HEADER -->

            <div
                class="
                    px-6
                    md:px-8
                    py-6
                    border-b
                    border-[#222B25]
                    flex
                    items-center
                    justify-between
                    gap-4
                "
            >

                <div>

                    <p
                        class="
                            text-xs
                            uppercase
                            tracking-[0.18em]
                            text-green-400
                            font-medium
                        "
                    >
                        Equipe
                    </p>

                    <h2
                        class="
                            text-2xl
                            font-bold
                            mt-1
                        "
                    >
                        Registrar funcionário
                    </h2>

                    <p
                        class="
                            text-sm
                            text-slate-500
                            mt-1
                        "
                    >
                        Defina os dados,
                        a loja e os acessos.
                    </p>

                </div>


                <button
                    type="button"
                    id="closeEmployeeModal"
                    class="
                        w-10
                        h-10
                        rounded-xl
                        border
                        border-[#29322C]
                        bg-[#141A16]
                        text-slate-400
                        hover:text-white
                        hover:border-red-500/30
                        transition
                        flex
                        items-center
                        justify-center
                    "
                >

                    <i
                        data-lucide="x"
                        class="w-5 h-5"
                    ></i>

                </button>

            </div>


            <!-- CONTEÚDO -->

            <form
                id="employeeForm"
                class="
                    flex-1
                    overflow-y-auto
                    p-6
                    md:p-8
                    space-y-8
                "
            >

                <!-- DADOS -->

                <section>

                    <div
                        class="
                            flex
                            items-center
                            gap-3
                            mb-5
                        "
                    >

                        <div
                            class="
                                w-9
                                h-9
                                rounded-xl
                                bg-green-500/10
                                border
                                border-green-500/10
                                flex
                                items-center
                                justify-center
                                text-green-400
                            "
                        >

                            <i
                                data-lucide="user-round"
                                class="w-4 h-4"
                            ></i>

                        </div>

                        <div>

                            <h3
                                class="
                                    font-semibold
                                "
                            >
                                Dados do funcionário
                            </h3>

                            <p
                                class="
                                    text-xs
                                    text-slate-500
                                "
                            >
                                Informações de acesso
                            </p>

                        </div>

                    </div>


                    <div
                        class="
                            grid
                            grid-cols-1
                            md:grid-cols-2
                            gap-5
                        "
                    >

                        <!-- Nome -->

                        <div>

                            <label
                                class="
                                    block
                                    text-sm
                                    text-slate-300
                                    mb-2
                                "
                            >
                                Nome completo
                            </label>

                            <input
                                id="employeeName"
                                type="text"
                                autocomplete="name"
                                required
                                placeholder="Ex.: João Silva"
                                class="
                                    w-full
                                    bg-[#0D120E]
                                    border
                                    border-[#29322C]
                                    rounded-2xl
                                    px-4
                                    py-3.5
                                    text-white
                                    outline-none
                                    focus:border-green-500/60
                                    focus:ring-4
                                    focus:ring-green-500/5
                                "
                            >

                        </div>


                        <!-- E-mail -->

                        <div>

                            <label
                                class="
                                    block
                                    text-sm
                                    text-slate-300
                                    mb-2
                                "
                            >
                                E-mail de acesso
                            </label>

                            <input
                                id="employeeEmail"
                                type="email"
                                autocomplete="email"
                                required
                                placeholder="joao@empresa.com"
                                class="
                                    w-full
                                    bg-[#0D120E]
                                    border
                                    border-[#29322C]
                                    rounded-2xl
                                    px-4
                                    py-3.5
                                    text-white
                                    outline-none
                                    focus:border-green-500/60
                                    focus:ring-4
                                    focus:ring-green-500/5
                                "
                            >

                        </div>


                        <!-- Senha -->

                        <div>

                            <label
                                class="
                                    block
                                    text-sm
                                    text-slate-300
                                    mb-2
                                "
                            >
                                Senha inicial
                            </label>

                            <input
                                id="employeePassword"
                                type="password"
                                autocomplete="new-password"
                                required
                                minlength="6"
                                placeholder="Mínimo de 6 caracteres"
                                class="
                                    w-full
                                    bg-[#0D120E]
                                    border
                                    border-[#29322C]
                                    rounded-2xl
                                    px-4
                                    py-3.5
                                    text-white
                                    outline-none
                                    focus:border-green-500/60
                                    focus:ring-4
                                    focus:ring-green-500/5
                                "
                            >

                        </div>


                        <!-- Loja -->

                        <div>

                            <label
                                class="
                                    block
                                    text-sm
                                    text-slate-300
                                    mb-2
                                "
                            >
                                Loja
                            </label>

                            <select
                                id="employeeStore"
                                required
                                class="
                                    w-full
                                    bg-[#0D120E]
                                    border
                                    border-[#29322C]
                                    rounded-2xl
                                    px-4
                                    py-3.5
                                    text-white
                                    outline-none
                                    focus:border-green-500/60
                                "
                            >

                                <option value="">
                                    Selecione a loja
                                </option>

                            </select>

                        </div>

                    </div>

                </section>


                <!-- CATEGORIA -->

                <section>

                    <div
                        class="
                            flex
                            items-center
                            gap-3
                            mb-5
                        "
                    >

                        <div
                            class="
                                w-9
                                h-9
                                rounded-xl
                                bg-green-500/10
                                border
                                border-green-500/10
                                flex
                                items-center
                                justify-center
                                text-green-400
                            "
                        >

                            <i
                                data-lucide="badge-check"
                                class="w-4 h-4"
                            ></i>

                        </div>

                        <div>

                            <h3
                                class="
                                    font-semibold
                                "
                            >
                                Categoria
                            </h3>

                            <p
                                class="
                                    text-xs
                                    text-slate-500
                                "
                            >
                                Define a função estrutural
                                do funcionário.
                            </p>

                        </div>

                    </div>


                    <select
                        id="employeeCategory"
                        required
                        class="
                            w-full
                            bg-[#0D120E]
                            border
                            border-[#29322C]
                            rounded-2xl
                            px-4
                            py-3.5
                            text-white
                            outline-none
                            focus:border-green-500/60
                        "
                    >

                        <option value="">
                            Selecione a categoria
                        </option>

                        <option
                            value="MANAGER"
                            data-category="Gerente"
                        >
                            Gerente
                        </option>

                        <option
                            value="EMPLOYEE"
                            data-category="Funcionário"
                        >
                            Funcionário
                        </option>

                        <option
                            value="TECHNICIAN"
                            data-category="Técnico"
                        >
                            Técnico
                        </option>

                    </select>

                </section>


                <!-- PERMISSÕES -->

                <section>

                    <div
                        class="
                            flex
                            flex-col
                            md:flex-row
                            md:items-center
                            md:justify-between
                            gap-3
                            mb-5
                        "
                    >

                        <div
                            class="
                                flex
                                items-center
                                gap-3
                            "
                        >

                            <div
                                class="
                                    w-9
                                    h-9
                                    rounded-xl
                                    bg-green-500/10
                                    border
                                    border-green-500/10
                                    flex
                                    items-center
                                    justify-center
                                    text-green-400
                                "
                            >

                                <i
                                    data-lucide="shield-check"
                                    class="w-4 h-4"
                                ></i>

                            </div>

                            <div>

                                <h3
                                    class="
                                        font-semibold
                                    "
                                >
                                    Permissões de acesso
                                </h3>

                                <p
                                    class="
                                        text-xs
                                        text-slate-500
                                    "
                                >
                                    Escolha exatamente
                                    o que esse funcionário
                                    poderá acessar.
                                </p>

                            </div>

                        </div>


                        <span
                            id="permissionCounter"
                            class="
                                text-xs
                                text-slate-500
                            "
                        >
                            0 permissões selecionadas
                        </span>

                    </div>


                    <div
                        id="permissionsContainer"
                        class="
                            grid
                            grid-cols-1
                            lg:grid-cols-2
                            gap-4
                        "
                    ></div>

                </section>


                <!-- MENSAGEM -->

                <div
                    id="employeeMessage"
                    class="
                        hidden
                        rounded-2xl
                        px-4
                        py-3
                        text-sm
                    "
                ></div>

            </form>


            <!-- FOOTER -->

            <div
                class="
                    px-6
                    md:px-8
                    py-5
                    border-t
                    border-[#222B25]
                    flex
                    flex-col-reverse
                    sm:flex-row
                    sm:justify-end
                    gap-3
                "
            >

                <button
                    type="button"
                    id="cancelEmployeeButton"
                    class="
                        px-5
                        py-3
                        rounded-2xl
                        border
                        border-[#29322C]
                        bg-[#141A16]
                        text-slate-300
                        hover:text-white
                        transition
                    "
                >
                    Cancelar
                </button>


                <button
                    type="submit"
                    form="employeeForm"
                    id="saveEmployeeButton"
                    class="
                        px-6
                        py-3
                        rounded-2xl
                        bg-green-500
                        text-black
                        font-semibold
                        hover:bg-green-400
                        transition
                        inline-flex
                        items-center
                        justify-center
                        gap-2
                    "
                >

                    <i
                        data-lucide="user-plus"
                        class="w-5 h-5"
                    ></i>

                    Registrar funcionário

                </button>

            </div>

        </div>

    `;


    document.body.appendChild(
        modal
    );


    lucide.createIcons();


    populateStores();

    populatePermissions();


    document
        .getElementById(
            "closeEmployeeModal"
        )
        .addEventListener(
            "click",
            closeEmployeeModal
        );


    document
        .getElementById(
            "cancelEmployeeButton"
        )
        .addEventListener(
            "click",
            closeEmployeeModal
        );


    document
        .getElementById(
            "employeeForm"
        )
        .addEventListener(
            "submit",
            submitEmployee
        );


    modal.addEventListener(
        "click",
        event => {

            if (
                event.target ===
                modal
            ) {

                closeEmployeeModal();

            }

        }
    );

}


// =========================================
// FECHAR MODAL
// =========================================

function closeEmployeeModal() {

    const modal =
        document.getElementById(
            "employeeModal"
        );


    if (modal)
        modal.remove();

}


// =========================================
// LOJAS
// =========================================

function populateStores() {

    const select =
        document.getElementById(
            "employeeStore"
        );


    stores.forEach(
        store => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                store.id;

            option.textContent =
                store.name;

            select.appendChild(
                option
            );

        }
    );

}


// =========================================
// PERMISSÕES
// =========================================

function populatePermissions() {

    const container =
        document.getElementById(
            "permissionsContainer"
        );


    const grouped =
        {};


    permissions.forEach(
        permission => {

            if (
                !grouped[
                    permission.category
                ]
            ) {

                grouped[
                    permission.category
                ] = [];

            }


            grouped[
                permission.category
            ].push(
                permission
            );

        }
    );


    Object.entries(
        grouped
    ).forEach(
        (
            [
                category,
                items
            ]
        ) => {

            const wrapper =
                document.createElement(
                    "div"
                );


            wrapper.className = `
                rounded-2xl
                border
                border-[#29322C]
                bg-[#0D120E]
                overflow-hidden
            `;


            wrapper.innerHTML = `

                <div
                    class="
                        px-4
                        py-3
                        border-b
                        border-[#222B25]
                        flex
                        items-center
                        justify-between
                    "
                >

                    <div>

                        <h4
                            class="
                                font-medium
                                text-slate-200
                            "
                        >
                            ${category}
                        </h4>

                        <p
                            class="
                                text-xs
                                text-slate-600
                                mt-0.5
                            "
                        >
                            ${items.length}
                            permissões
                        </p>

                    </div>


                    <button
                        type="button"
                        class="
                            select-all-permissions
                            text-xs
                            text-green-400
                            hover:text-green-300
                        "
                    >
                        Selecionar todas
                    </button>

                </div>


                <div
                    class="
                        p-3
                        space-y-1
                    "
                >

                    ${items
                        .map(
                            permission => `

                                <label
                                    class="
                                        flex
                                        items-center
                                        gap-3
                                        p-3
                                        rounded-xl
                                        hover:bg-[#141A16]
                                        cursor-pointer
                                        transition
                                    "
                                >

                                    <input
                                        type="checkbox"
                                        class="
                                            permission-checkbox
                                            accent-green-500
                                            w-4
                                            h-4
                                        "
                                        value="${permission.code}"
                                    >

                                    <span
                                        class="
                                            text-sm
                                            text-slate-300
                                        "
                                    >
                                        ${permission.name}
                                    </span>

                                </label>

                            `
                        )
                        .join("")}

                </div>

            `;


            container.appendChild(
                wrapper
            );


            wrapper
                .querySelector(
                    ".select-all-permissions"
                )
                .addEventListener(
                    "click",
                    () => {

                        const checkboxes =
                            wrapper.querySelectorAll(
                                ".permission-checkbox"
                            );


                        const shouldSelect =
                            [
                                ...checkboxes
                            ]
                            .some(
                                checkbox =>
                                    !checkbox.checked
                            );


                        checkboxes.forEach(
                            checkbox => {

                                checkbox.checked =
                                    shouldSelect;

                            }
                        );


                        updatePermissionCounter();

                    }
                );

        }
    );


    container
        .addEventListener(
            "change",
            event => {

                if (
                    event.target.classList.contains(
                        "permission-checkbox"
                    )
                ) {

                    updatePermissionCounter();

                }

            }
        );

}


// =========================================
// CONTADOR
// =========================================

function updatePermissionCounter() {

    const selected =
        document.querySelectorAll(
            "#employeeModal .permission-checkbox:checked"
        ).length;


    const counter =
        document.getElementById(
            "permissionCounter"
        );


    if (!counter)
        return;


    counter.textContent =
        `${selected} ${
            selected === 1
                ? "permissão"
                : "permissões"
        } selecionadas`;

}


// =========================================
// SUBMIT
// =========================================

async function submitEmployee(
    event
) {

    event.preventDefault();


    const form =
        document.getElementById(
            "employeeForm"
        );


    const button =
        document.getElementById(
            "saveEmployeeButton"
        );


    const message =
        document.getElementById(
            "employeeMessage"
        );


    const name =
        document.getElementById(
            "employeeName"
        ).value.trim();


    const email =
        document.getElementById(
            "employeeEmail"
        ).value.trim();


    const password =
        document.getElementById(
            "employeePassword"
        ).value;


    const storeId =
        document.getElementById(
            "employeeStore"
        ).value;


    const categorySelect =
        document.getElementById(
            "employeeCategory"
        );


    const role =
        categorySelect.value;


    const category =
        categorySelect
            .selectedOptions[0]
            ?.dataset.category ||
        "";


    const selectedPermissions =
        [
            ...document.querySelectorAll(
                "#employeeModal .permission-checkbox:checked"
            )
        ]
        .map(
            checkbox =>
                checkbox.value
        );


    if (!name) {

        showEmployeeMessage(
            "Informe o nome completo.",
            "error"
        );

        return;

    }


    if (!email) {

        showEmployeeMessage(
            "Informe o e-mail de acesso.",
            "error"
        );

        return;

    }


    if (
        password.length < 6
    ) {

        showEmployeeMessage(
            "A senha precisa ter pelo menos 6 caracteres.",
            "error"
        );

        return;

    }


    if (!storeId) {

        showEmployeeMessage(
            "Selecione a loja.",
            "error"
        );

        return;

    }


    if (!role) {

        showEmployeeMessage(
            "Selecione a categoria.",
            "error"
        );

        return;

    }


    button.disabled = true;


    button.innerHTML = `
        <i
            data-lucide="loader-circle"
            class="w-5 h-5 animate-spin"
        ></i>

        Registrando...
    `;


    lucide.createIcons();


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .functions.invoke(
                    "create-employee",
                    {
                        body: {

                            email,

                            password,

                            full_name:
                                name,

                            store_id:
                                storeId,

                            category,

                            role,

                            permissions:
                                selectedPermissions

                        }
                    }
                );


        if (error)
            throw error;


        if (
            !data ||
            !data.success
        ) {

            throw new Error(
                data?.error ||
                "Não foi possível registrar o funcionário."
            );

        }


        showEmployeeMessage(
            "Funcionário registrado com sucesso!",
            "success"
        );


        form.reset();


        updatePermissionCounter();


        button.innerHTML = `
            <i
                data-lucide="check"
                class="w-5 h-5"
            ></i>

            Funcionário registrado
        `;


        lucide.createIcons();


        setTimeout(
            closeEmployeeModal,
            1200
        );


    }
    catch (error) {
    
        console.error(
            "Erro ao registrar funcionário:",
            error
        );
    
        // =====================================
        // TENTAR OBTER A RESPOSTA REAL
        // DA EDGE FUNCTION
        // =====================================
    
        let realError =
            error?.message ||
            "Erro ao registrar funcionário.";
    
        try {
    
            if (
                error?.context &&
                typeof error.context.json ===
                    "function"
            ) {
    
                const response =
                    await error.context.json();
    
                console.error(
                    "RESPOSTA DA EDGE FUNCTION:",
                    response
                );
    
                realError =
                    response?.error ||
                    realError;
    
            }
    
        }
            
        catch (readError) {
    
            console.error(
                "Não foi possível ler a resposta da Edge Function:",
                readError
            );
    
        }
    
    
        // =====================================
        // MOSTRAR ERRO REAL
        // =====================================
    
        showEmployeeMessage(
            realError,
            "error"
        );
    
    
        // =====================================
        // RESTAURAR BOTÃO
        // =====================================
    
        button.disabled =
            false;
    
    
        button.innerHTML = `
            <i
                data-lucide="user-plus"
                class="w-5 h-5"
            ></i>
    
            Registrar funcionário
        `;
    
    
        lucide.createIcons();
    
    }

}
// =========================================
// MENSAGEM
// =========================================

function showEmployeeMessage(
    text,
    type = "error"
) {

    const message =
        document.getElementById(
            "employeeMessage"
        );


    if (!message)
        return;


    message.className = `
        rounded-2xl
        px-4
        py-3
        text-sm
        ${
            type === "success"
                ? "bg-green-500/10 text-green-400 border border-green-500/20"
                : "bg-red-500/10 text-red-400 border border-red-500/20"
        }
    `;


    message.textContent =
        text;


    message.classList.remove(
        "hidden"
    );

}

// =========================================
// EMPRESA
// =========================================

function setInputValue(id, value) {

    const input =
        document.getElementById(id);

    if (!input)
        return;

    input.value =
        value ?? "";

}


// =========================================
// ABRIR MODAL DA EMPRESA
// =========================================

function openCompanyModal() {

    if (!company) {

        alert(
            "Não foi possível carregar os dados da empresa."
        );

        return;

    }

    setInputValue(
        "companyName",
        company.name
    );

    setInputValue(
        "companyDocument",
        company.document
    );

    setInputValue(
        "companyPhone",
        company.phone
    );

    setInputValue(
        "companyEmail",
        company.email
    );

    pendingCompanyLogoFile = null;
    removeCompanyLogo = false;
    renderCompanyLogoPreview(company.logo_url || null);

    const modal =
        document.getElementById(
            "companyModal"
        );

    if (!modal)
        return;

    modal.classList.remove("hidden");
    modal.classList.add("flex");
    document.body.classList.add("overflow-hidden");

}


// =========================================
// LOGO DA EMPRESA
// =========================================

function renderCompanyLogoPreview(url) {

    const preview = document.getElementById("companyLogoPreview");
    const removeButton = document.getElementById("removeCompanyLogoButton");
    const status = document.getElementById("companyLogoStatus");

    if (!preview) return;

    if (url) {
        preview.innerHTML = `
            <img src="${escapeHtmlAttribute(url)}" alt="Logo da empresa" class="h-full w-full object-contain p-2">
        `;
    } else {
        preview.innerHTML = `<i data-lucide="image" class="h-7 w-7"></i>`;
    }

    if (removeButton) {
        const show = !!url || !!pendingCompanyLogoFile;
        removeButton.classList.toggle("hidden", !show);
        removeButton.classList.toggle("flex", show);
    }

    if (status) {
        status.textContent = pendingCompanyLogoFile
            ? `Nova logo selecionada: ${pendingCompanyLogoFile.name}`
            : (removeCompanyLogo
                ? "A logo será removida ao salvar."
                : (url ? "Logo atual da empresa." : "PNG, JPG ou WEBP · máximo de 2 MB"));
    }

    if (window.lucide) lucide.createIcons();
}

function handleCompanyLogoSelection(event) {

    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
        alert("Escolha uma imagem PNG, JPG ou WEBP.");
        event.target.value = "";
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        alert("A logo deve ter no máximo 2 MB.");
        event.target.value = "";
        return;
    }

    pendingCompanyLogoFile = file;
    removeCompanyLogo = false;

    const objectUrl = URL.createObjectURL(file);
    renderCompanyLogoPreview(objectUrl);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function markCompanyLogoForRemoval() {

    pendingCompanyLogoFile = null;
    removeCompanyLogo = true;

    const input = document.getElementById("companyLogoInput");
    if (input) input.value = "";

    renderCompanyLogoPreview(null);
}

function companyLogoExtension(file) {

    const extensionByType = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp"
    };

    return extensionByType[file.type] || "png";
}

async function uploadCompanyLogo(companyId, file) {

    const extension = companyLogoExtension(file);
    const path = `companies/${companyId}/logo.${extension}`;

    // Não usamos upsert:true aqui.
    // O Storage do projeto rejeita o overwrite por RLS.
    // Removemos a logo anterior e fazemos um INSERT novo.
    await deleteCompanyLogoFile(companyId);

    const { error: uploadError } = await supabaseClient.storage
        .from(COMPANY_LOGO_BUCKET)
        .upload(path, file, {
            upsert: false,
            contentType: file.type,
            cacheControl: "3600"
        });

    if (uploadError) throw uploadError;

    const { data } = supabaseClient.storage
        .from(COMPANY_LOGO_BUCKET)
        .getPublicUrl(path);

    if (!data?.publicUrl) {
        throw new Error("Não foi possível obter a URL pública da logo.");
    }

    return `${data.publicUrl}?v=${Date.now()}`;
}

async function deleteCompanyLogoFile(companyId) {

    const paths = [
        `companies/${companyId}/logo.png`,
        `companies/${companyId}/logo.jpg`,
        `companies/${companyId}/logo.webp`
    ];

    const { error } = await supabaseClient.storage
        .from(COMPANY_LOGO_BUCKET)
        .remove(paths);

    if (error) throw error;
}

function escapeHtmlAttribute(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}


// =========================================
// FECHAR MODAL DA EMPRESA
// =========================================

function closeCompanyModal() {

    const modal =
        document.getElementById(
            "companyModal"
        );

    if (!modal)
        return;

    modal.classList.add("hidden");
    modal.classList.remove("flex");
    document.body.classList.remove("overflow-hidden");

}


// =========================================
// SALVAR EMPRESA
// =========================================

async function saveCompany(event) {

    event.preventDefault();

    if (!company?.id) {

        alert(
            "Empresa não encontrada."
        );

        return;

    }

    const payload = {
        name:
            document
                .getElementById("companyName")
                ?.value
                .trim(),

        document:
            document
                .getElementById("companyDocument")
                ?.value
                .trim() || null,

        phone:
            document
                .getElementById("companyPhone")
                ?.value
                .trim() || null,

        email:
            document
                .getElementById("companyEmail")
                ?.value
                .trim() || null
    };

    if (!payload.name) {

        alert(
            "Informe o nome da empresa."
        );

        return;

    }

    try {

        let nextLogoUrl = company.logo_url || null;

        if (pendingCompanyLogoFile) {
            nextLogoUrl = await uploadCompanyLogo(
                company.id,
                pendingCompanyLogoFile
            );
        }
        else if (removeCompanyLogo) {
            await deleteCompanyLogoFile(company.id);
            nextLogoUrl = null;
        }

        payload.logo_url = nextLogoUrl;

        const savedCompany =
            await Api.updateCompany(
                company.id,
                payload
            );

        company = {
            ...company,
            ...savedCompany
        };

        if (appContext?.company) {

            appContext.company = {
                ...appContext.company,
                ...savedCompany
            };

        }

        pendingCompanyLogoFile = null;
        removeCompanyLogo = false;
        renderCompanyLogoPreview(company.logo_url || null);

        closeCompanyModal();

        alert(
            "Dados da empresa atualizados com sucesso!"
        );

    }
    catch (error) {

        console.error(
            "Erro ao atualizar empresa:",
            error
        );

        alert(
            error.message ||
            "Não foi possível atualizar a empresa."
        );

    }

}


// =========================================
// MODAL DE LOJAS
// =========================================

function openStoresModal() {

    const modal =
        document.getElementById(
            "storesModal"
        );

    const container =
        document.getElementById(
            "storesEditContainer"
        );

    if (!modal) {

        alert(
            "O modal de lojas ainda não foi encontrado no HTML."
        );

        return;

    }

    if (!container) {

        alert(
            "O container de lojas ainda não foi encontrado no HTML."
        );

        return;

    }

    renderStores();

    modal.classList.remove("hidden");
    modal.classList.add("flex");
    document.body.classList.add("overflow-hidden");

}

// =========================================
// RENDERIZAR LOJAS
// =========================================

function renderStores() {
    const container = document.getElementById("storesEditContainer");
    if (!container) return;

    if (!Array.isArray(stores) || stores.length === 0) {
        container.innerHTML = `
            <div class="rounded-2xl border border-dashed border-[#29322C] bg-[#0D120E] p-8 text-center">
                <div class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#29322C] bg-[#141A16] text-slate-500">
                    <i data-lucide="store" class="h-6 w-6"></i>
                </div>
                <h4 class="text-lg font-semibold text-white">Nenhuma loja encontrada</h4>
                <p class="mt-2 text-sm text-slate-500">Nenhuma loja foi cadastrada para esta empresa.</p>
            </div>`;
        if (window.lucide) lucide.createIcons();
        return;
    }

    container.innerHTML = stores.map((store, index) => `
        <form class="store-edit-form rounded-2xl border border-[#29322C] bg-[#0D120E] p-5 space-y-4" data-store-id="${escapeHtml(store.id)}">
            <div class="flex items-center justify-between gap-3 border-b border-[#222B25] pb-4">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#29322C] bg-[#141A16] text-green-400"><i data-lucide="store" class="h-5 w-5"></i></div>
                    <div class="min-w-0"><h4 class="truncate text-lg font-semibold text-white">${escapeHtml(store.name || `Loja ${index + 1}`)}</h4><p class="mt-1 text-xs text-slate-500">Editar informações da unidade</p></div>
                </div>
                <span class="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-400">Ativa</span>
            </div>
            <div class="grid gap-4 md:grid-cols-2">
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Nome da loja</span><input name="name" required maxlength="120" value="${escapeHtml(store.name || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Telefone</span><input name="phone" value="${escapeHtml(store.phone || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">E-mail</span><input name="email" type="email" value="${escapeHtml(store.email || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">CEP</span><input name="zip_code" value="${escapeHtml(store.zip_code || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Estado (UF)</span><input name="state" maxlength="2" value="${escapeHtml(store.state || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white uppercase outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Cidade</span><input name="city" value="${escapeHtml(store.city || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Bairro</span><input name="neighborhood" value="${escapeHtml(store.neighborhood || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Rua / Logradouro</span><input name="street" value="${escapeHtml(store.street || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block"><span class="mb-2 block text-xs font-medium text-slate-400">Número</span><input name="number" value="${escapeHtml(store.number || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
                <label class="block md:col-span-2"><span class="mb-2 block text-xs font-medium text-slate-400">Complemento</span><input name="complement" value="${escapeHtml(store.complement || '')}" class="w-full rounded-xl border border-[#29372E] bg-[#090E0B] px-4 py-3 text-sm text-white outline-none focus:border-green-500"></label>
            </div>
            <div class="flex justify-end border-t border-[#222B25] pt-4">
                <button type="submit" class="inline-flex items-center gap-2 rounded-xl bg-green-500 px-5 py-3 text-sm font-semibold text-black transition hover:bg-green-400 disabled:cursor-wait disabled:opacity-60"><i data-lucide="save" class="h-4 w-4"></i> Salvar alterações</button>
            </div>
        </form>`).join("");

    container.querySelectorAll(".store-edit-form").forEach(form => {
        form.addEventListener("submit", saveStoreChanges);
    });
    if (window.lucide) lucide.createIcons();
}

async function saveStoreChanges(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const storeId = form.dataset.storeId;
    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const payload = {
        name: String(formData.get("name") || "").trim(),
        phone: String(formData.get("phone") || "").trim() || null,
        email: String(formData.get("email") || "").trim() || null,
        zip_code: String(formData.get("zip_code") || "").trim() || null,
        state: String(formData.get("state") || "").trim().toUpperCase() || null,
        city: String(formData.get("city") || "").trim() || null,
        neighborhood: String(formData.get("neighborhood") || "").trim() || null,
        street: String(formData.get("street") || "").trim() || null,
        number: String(formData.get("number") || "").trim() || null,
        complement: String(formData.get("complement") || "").trim() || null
    };

    if (!payload.name) {
        alert("Informe o nome da loja.");
        return;
    }

    try {
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.dataset.originalText = submitButton.innerHTML;
            submitButton.textContent = "Salvando...";
        }

        const updatedStore = await Api.updateStore(storeId, payload);
        stores = stores.map(item => item.id === storeId ? { ...item, ...updatedStore } : item);
        renderStores();
        alert("Dados da loja atualizados com sucesso!");
    } catch (error) {
        console.error("Erro ao atualizar loja:", error);
        alert(error?.message || "Não foi possível atualizar os dados da loja.");
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.innerHTML = submitButton.dataset.originalText || "Salvar alterações";
        }
    }
}

// =========================================
// PROTEGER TEXTO HTML
// =========================================

function escapeHtml(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}

// =========================================
// FECHAR MODAL DE LOJAS
// =========================================

function closeStoresModal() {

    const modal =
        document.getElementById(
            "storesModal"
        );

    if (!modal)
        return;

    modal.classList.add("hidden");
    modal.classList.remove("flex");
    document.body.classList.remove("overflow-hidden");

}


// =========================================
// PREFERÊNCIAS — TEMA
// =========================================
document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("preferencesModal");
    const openButton = document.getElementById("openPreferencesButton");
    const closeButton = document.getElementById("closePreferencesButton");

    const open = () => {
        if (!modal) return;
        modal.classList.remove("hidden");
        modal.classList.add("flex");
        updateThemeChoices();
    };
    const close = () => {
        if (!modal) return;
        modal.classList.add("hidden");
        modal.classList.remove("flex");
    };

    openButton?.addEventListener("click", open);
    closeButton?.addEventListener("click", close);
    modal?.addEventListener("click", event => {
        if (event.target === modal) close();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") close();
    });

    modal?.querySelectorAll("[data-theme-choice]").forEach(button => {
        button.addEventListener("click", () => {
            const theme = button.dataset.themeChoice;
            window.NekkoThemePreferences?.set(theme);
            updateThemeChoices();
        });
    });

    function updateThemeChoices() {
        const current = window.NekkoThemePreferences?.get() || "default";
        modal?.querySelectorAll("[data-theme-choice]").forEach(button => {
            const active = button.dataset.themeChoice === current;
            button.classList.toggle("ring-2", active);
            button.classList.toggle("ring-green-400", active && current === "default");
            button.classList.toggle("ring-teal-600", active && current === "light");
            button.setAttribute("aria-pressed", String(active));
        });
    }
});


/* Assinatura da empresa: consulta somente leitura, respeitando RLS. */
async function loadCompanySubscription() {
    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };
    const statusEl = document.getElementById("subscriptionStatus");
    const dateLabel = value => {
        if (!value) return "Não informado";
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "Não informado" :
            new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
    };
    const moneyLabel = (value, currency = "BRL") => {
        const amount = Number(value);
        return Number.isFinite(amount) ?
            new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(amount) :
            "Valor não informado";
    };
    const statuses = {
        active: "Ativa", pending: "Pendente", past_due: "Pagamento pendente",
        trialing: "Em avaliação", canceled: "Cancelada", cancelled: "Cancelada",
        incomplete: "Incompleta", unpaid: "Não paga", paused: "Pausada"
    };
    const methods = {
        credit_card: "Cartão de crédito", pix: "Pix",
        boleto: "Boleto", manual: "Cobrança manual"
    };

    try {
        if (!appContext?.company?.id || typeof supabaseClient === "undefined") {
            throw new Error("Contexto da empresa indisponível.");
        }

        const { data, error } = await supabaseClient
            .from("company_subscriptions")
            .select("id, plan_id, status, billing_provider, billing_method, amount, currency, next_payment_at, last_paid_at, cancel_at_period_end, created_at, metadata")
            .eq("company_id", appContext.company.id)
            .order("created_at", { ascending: false })
            .limit(20);
        if (error) throw error;

        const rows = data || [];
        const subscription =
            rows.find(row => String(row.status || "").toLowerCase() === "active") ||
            rows.find(row => ["pending", "past_due", "trialing", "incomplete", "unpaid", "paused"].includes(String(row.status || "").toLowerCase())) ||
            rows[0];

        if (!subscription) {
            setText("subscriptionStatus", "Sem assinatura online");
            if (statusEl) statusEl.dataset.state = "unavailable";
            setText("subscriptionPlanName", "Plano não vinculado");
            setText("subscriptionPrice", "Consulte o atendimento NEKKO");
            setText("subscriptionLastPayment", "—");
            setText("subscriptionNextPayment", "—");
            setText("subscriptionBillingMethod", "Nenhuma cobrança online encontrada para esta empresa.");
            setText("subscriptionNotice", "Acordos de cobrança manual ou legados não são alterados por esta tela.");
            return;
        }

        let plan = null;
        if (subscription.plan_id) {
            const result = await supabaseClient
                .from("subscription_plans")
                .select("name, code, amount, currency, billing_interval")
                .eq("id", subscription.plan_id)
                .maybeSingle();
            if (result.error) console.warn("[NEKKO OS] Erro ao consultar plano:", result.error);
            else plan = result.data;
        }

        const status = String(subscription.status || "").toLowerCase();
        setText("subscriptionStatus", statuses[status] || status || "Indefinido");
        if (statusEl) statusEl.dataset.state = status;
        setText("subscriptionPlanName", plan?.name || "Plano contratado");
        setText("subscriptionPrice", `${moneyLabel(subscription.amount, subscription.currency)} / ${plan?.billing_interval === "year" ? "ano" : "mês"}`);
        setText("subscriptionLastPayment", dateLabel(subscription.last_paid_at));
        setText("subscriptionNextPayment", dateLabel(subscription.next_payment_at));

        const method = methods[subscription.billing_method] || subscription.billing_method || "Não informado";
        const provider = subscription.billing_provider === "mercadopago" ? "Mercado Pago" : (subscription.billing_provider || "Provedor não informado");
        setText("subscriptionBillingMethod", `${method} • ${provider}`);

        const metadata = subscription.metadata && typeof subscription.metadata === "object" ? subscription.metadata : {};
        const testEnvironment = metadata.environment === "test";
        const badge = document.getElementById("subscriptionEnvironment");
        if (badge) badge.classList.toggle("hidden", !testEnvironment);

        const reconcileButton = document.getElementById("reconcileSubscriptionButton");
        const canReconcile = testEnvironment && ["pending", "active", "past_due"].includes(status);
        if (reconcileButton) {
            reconcileButton.classList.toggle("hidden", !canReconcile);
            reconcileButton.dataset.subscriptionId = subscription.id;
        }

        if (testEnvironment) {
            setText("subscriptionNotice", "Registro de ambiente de testes. Esta confirmação não representa uma cobrança real.");
        } else if (subscription.cancel_at_period_end) {
            setText("subscriptionNotice", "O cancelamento está programado para o fim do período vigente.");
        } else if (status === "active") {
            setText("subscriptionNotice", "Assinatura ativa. Os dados são exibidos conforme o cadastro de cobrança.");
        } else {
            setText("subscriptionNotice", "Para alterar sua assinatura ou resolver pendências, entre em contato com o atendimento NEKKO.");
        }
    } catch (error) {
        console.error("[NEKKO OS] Erro ao carregar assinatura:", error);
        setText("subscriptionStatus", "Indisponível");
        if (statusEl) statusEl.dataset.state = "unavailable";
        setText("subscriptionPlanName", "Não foi possível consultar");
        setText("subscriptionPrice", "Tente novamente mais tarde");
        setText("subscriptionLastPayment", "—");
        setText("subscriptionNextPayment", "—");
        setText("subscriptionBillingMethod", "Não foi possível carregar os dados de cobrança.");
        setText("subscriptionNotice", "Nenhum dado da assinatura foi alterado.");
    }
}


async function reconcilePendingTestSubscription() {
    const button = document.getElementById("reconcileSubscriptionButton");
    const status = document.getElementById("subscriptionStatus");
    const subscriptionId = button?.dataset.subscriptionId;
    if (!subscriptionId) return;

    for (const delay of [0, 5000, 15000, 30000]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if (button.classList.contains("hidden") || button.dataset.subscriptionId !== subscriptionId ||
            status?.dataset.state !== "pending") return;
        if (document.hidden || button.disabled) continue;

        await reconcileCompanySubscription(null, { silent: true });
    }
}

/* Sincroniza a assinatura de teste consultando o estado real no Mercado Pago. */
async function reconcileCompanySubscription(_event, { silent = false } = {}) {
    const button = document.getElementById("reconcileSubscriptionButton");
    const label = button?.querySelector("[data-button-label]");
    if (!button || button.disabled || !button.dataset.subscriptionId || !appContext?.company?.id) return;

    const originalLabel = label?.textContent || "Sincronizar assinatura";
    button.disabled = true;
    if (label) label.textContent = "Consultando Mercado Pago...";

    try {
        const { data, error } = await supabaseClient.functions.invoke(
            "reconcile-test-subscription",
            {
                body: {
                    company_id: appContext.company.id,
                    subscription_id: button.dataset.subscriptionId
                }
            }
        );

        if (error) {
            let message = error.message || "Não foi possível sincronizar a assinatura.";
            if (error.context && typeof error.context.json === "function") {
                try {
                    const details = await error.context.json();
                    message = details.error || details.message || message;
                } catch (_) {}
            }
            throw new Error(message);
        }

        if (!data?.success) {
            throw new Error(data?.error || "O Mercado Pago não confirmou a sincronização.");
        }

        await loadCompanySubscription();
        if (silent) return;
        const statusLabels = {
            active: "ativa",
            pending: "pendente",
            past_due: "com pagamento pendente",
            canceled: "cancelada"
        };
        window.alert(
            `Assinatura consultada com sucesso. Status atual: ${statusLabels[data.status] || data.status || "atualizado"}.`
        );
    } catch (error) {
        console.error("[NEKKO OS] Erro ao sincronizar assinatura:", error);
        if (!silent) window.alert(error.message || "Não foi possível sincronizar a assinatura. Tente novamente.");
    } finally {
        button.disabled = false;
        if (label) label.textContent = originalLabel;
        if (window.lucide) window.lucide.createIcons();
    }
}

function setupCustomerRegistration() {
    const storeSelect = document.getElementById("registrationStore");
    const url = document.getElementById("customerRegistrationUrl");
    const status = document.getElementById("customerRegistrationStatus");
    const generate = document.getElementById("generateRegistrationLink");
    const revoke = document.getElementById("revokeRegistrationLink");
    const copy = document.getElementById("copyRegistrationLink");
    stores.filter(store => store.active !== false).forEach(store => {
        storeSelect.add(new Option(store.name, store.id));
    });

    async function manageLink(action) {
        const storeId = storeSelect.value;
        if (!storeId) {
            generate.disabled = revoke.disabled = copy.disabled = true;
            status.textContent = "Cadastre uma loja ativa para gerar um link.";
            return;
        }
        storeSelect.disabled = generate.disabled = revoke.disabled = copy.disabled = true;
        try {
            const { data: token, error } = await supabaseClient.rpc("manage_customer_registration_link", {
                p_store_id: storeId, p_action: action
            });
            if (error) throw error;
            url.value = token ? new URL(`../customers/register.html#link=${token}`, location.href).href : "";
            url.hidden = !token;
            status.textContent = token ? "Link ativo." : "Nenhum link ativo para esta loja.";
        } catch {
            url.value = "";
            url.hidden = true;
            status.textContent = "Não foi possível consultar ou alterar o link.";
        } finally {
            storeSelect.disabled = generate.disabled = false;
            revoke.disabled = copy.disabled = !url.value;
        }
    }

    storeSelect.addEventListener("change", () => manageLink("get"));
    generate.addEventListener("click", () => {
        if (!url.value || confirm("Gerar outro link invalida o link já compartilhado. Continuar?")) manageLink("rotate");
    });
    revoke.addEventListener("click", () => {
        if (confirm("Revogar o link público desta loja?")) manageLink("revoke");
    });
    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(url.value);
            status.textContent = "Link copiado.";
        } catch {
            url.select();
            status.textContent = "Selecione e copie o link exibido.";
        }
    });
    void manageLink("get");
}

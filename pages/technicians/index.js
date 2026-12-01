// =========================================
// NEKKO OS
// Técnicos
// =========================================

let context = null;

document.addEventListener("DOMContentLoaded", async () => {

    try {

        const result = await Bootstrap.init();

        if (result.status !== "READY") {

            window.location.href = "../login/login.html";
            return;

        }

        context = result.context;

        await loadTechnicians();

    }

    catch (error) {

        console.error(error);

        alert(error.message);

    }

});


// =========================================
// Carregar Técnicos
// =========================================

async function loadTechnicians() {

    try {

        const technicians =
            await Api.getTechnicians(
                context.company.id
            );
        
        const stats =
            await Api.getTechnicianStats(
                context.company.id
            );
        
        renderTechnicians(
            technicians,
            stats
        );

    }

    catch (error) {

        console.error(error);

        alert(error.message);

    }

}

// =========================================
// Renderizar
// =========================================

function renderTechnicians(
    technicians,
    stats
) {
    
    const list =
        document.getElementById("techniciansList");

    const empty =
        document.getElementById("emptyState");

    list.innerHTML = "";

    if (!technicians.length) {

        empty.classList.remove("hidden");

        return;

    }

    empty.classList.add("hidden");

    technicians.forEach(technician => {

        const info = stats[technician.name] || {

            services: 0,
        
            revenue: 0
        
        };

        list.insertAdjacentHTML("beforeend", `

        <div
            class="bg-[#141A16]
                   border
                   border-[#29322C]
                   rounded-3xl
                   p-6
                   hover:border-green-500
                   transition">

            <div class="flex items-center justify-between">

                <h2 class="text-xl font-semibold">

                    <span data-technician-name></span>

                </h2>

                <span class="${
                    technician.active

                        ? "text-green-400"

                        : "text-red-400"

                } text-sm font-semibold">

                    ${
                        technician.active

                            ? "Ativo"

                            : "Inativo"
                    }

                </span>

            </div>

            <p class="text-slate-500 mt-3">

                📍 <span data-technician-store></span>

            </p>

            <div
                class="border-t border-[#29322C] my-5">
            </div>

            <div class="space-y-2">

                <p>

                    🔧 Serviços:
                    <strong>${info.services}</strong>

                </p>

                <p>

                    💰 Faturamento:
                    <strong>

    R$ ${info.revenue.toLocaleString("pt-BR", {

                minimumFractionDigits: 2
        
            })}
        
        </strong>
                </p>

            </div>

            <a class="mt-5 inline-block rounded-xl border border-[#29322C] px-4 py-2 text-sm hover:border-green-500">
                Editar técnico
            </a>
        </div>
        `);

        const card = list.lastElementChild;
        card.querySelector("[data-technician-name]").textContent = technician.name;
        card.querySelector("[data-technician-store]").textContent = technician.stores?.name || "Todas as lojas";
        card.querySelector("a").href = `./create.html?edit=${encodeURIComponent(technician.id)}`;
    });
}

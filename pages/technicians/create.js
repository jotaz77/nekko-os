document.addEventListener("DOMContentLoaded", async () => {
    const form = document.getElementById("technicianForm");
    const submit = form.querySelector('[type="submit"]');
    const editId = new URLSearchParams(location.search).get("edit");
    const storeField = document.getElementById("store");
    const nameField = document.getElementById("name");
    const phoneField = document.getElementById("phone");
    const emailField = document.getElementById("email");
    submit.disabled = true;

    try {
        const result = await Bootstrap.init();
        if (result.status !== "READY") {
            location.href = "../login/login.html";
            return;
        }

        const companyId = result.context.company.id;
        const { data: stores, error } = await supabaseClient.from("stores")
            .select("id,name").eq("company_id", companyId).order("name");
        if (error) throw error;
        stores.forEach(store => storeField.add(new Option(store.name, store.id)));

        if (editId !== null) {
            document.title = "Editar Técnico • NEKKO OS";
            document.querySelector("h1").textContent = "Editar técnico";
            submit.textContent = "Salvar alterações";
            const { data: technician, error: loadError } = await supabaseClient
                .from("technicians").select("name,phone,email,store_id,active")
                .eq("company_id", companyId).eq("id", editId).single();
            if (loadError) throw new Error("Não foi possível abrir este técnico para edição.");
            nameField.value = technician.name;
            phoneField.value = technician.phone || "";
            emailField.value = technician.email || "";
            storeField.value = technician.store_id || "";
            form.querySelector(`[name="active"][value="${Boolean(technician.active)}"]`).checked = true;
        }

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (submit.disabled) return;
            const name = nameField.value.trim();
            if (!name) {
                alert("Informe o nome do técnico.");
                nameField.focus();
                return;
            }

            const technician = {
                store_id: storeField.value || null,
                name,
                phone: phoneField.value.trim() || null,
                email: emailField.value.trim() || null,
                active: form.querySelector('[name="active"]:checked').value === "true"
            };

            submit.disabled = true;
            try {
                if (editId !== null) {
                    const { error: updateError } = await supabaseClient.from("technicians")
                        .update(technician).eq("id", editId).eq("company_id", companyId)
                        .select("id").single();
                    if (updateError) throw updateError;
                } else {
                    await Api.createTechnician({ ...technician, company_id: companyId });
                }
                location.href = "./index.html";
            } catch (error) {
                console.error(error);
                alert(error.message);
                submit.disabled = false;
            }
        });
        submit.disabled = false;
    } catch (error) {
        console.error(error);
        alert(error.message);
    }
});

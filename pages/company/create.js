const form = document.getElementById("companyForm");
const submitButton = document.getElementById("btnCreate");

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    hideMessage();

    const name = document.getElementById("name").value.trim();
    const documentNumber = document.getElementById("document").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const email = document.getElementById("email").value.trim();

    if (!name) {
        showMessage("Informe o nome da empresa para continuar.");
        document.getElementById("name").focus();
        return;
    }

    if (email && !document.getElementById("email").checkValidity()) {
        showMessage("Informe um endereço de e-mail válido.");
        document.getElementById("email").focus();
        return;
    }

    submitButton.disabled = true;
    setButtonLoading("btnCreate", "Criando empresa...");

    try {
        const {
            data: { user },
            error: userError
        } = await supabaseClient.auth.getUser();

        if (userError) throw userError;

        if (!user) {
            window.location.href = "../login/login.html";
            return;
        }

        const { data: companyId, error: companyError } = await supabaseClient.rpc(
            "complete_billing_onboarding", {
                p_name: name, p_document: documentNumber || null,
                p_phone: phone || null, p_email: email || null
            }
        );
        if (companyError) throw companyError;
        const company = { id: companyId, name };

        // Atualiza somente o contexto da empresa. Não limpa o armazenamento inteiro,
        // pois isso poderia apagar a sessão/autenticação do Supabase.
        localStorage.setItem("company_id", company.id);
        localStorage.setItem("company_name", company.name);

        // Evita reaproveitar uma loja selecionada anteriormente, sem apagar outros dados.
        localStorage.removeItem("store_id");
        localStorage.removeItem("store_name");
        sessionStorage.removeItem("store_id");
        sessionStorage.removeItem("store_name");

        showMessage("Empresa criada com sucesso! Vamos configurar sua primeira loja.", "success");

        window.setTimeout(() => {
            window.location.href = "../store/create.html";
        }, 900);

    } catch (error) {
        console.error("[NEKKO OS] Erro ao criar empresa:", error);
        showMessage(error?.message || "Não foi possível criar a empresa. Tente novamente.");
        submitButton.disabled = false;
        resetButton("btnCreate");
    }
});

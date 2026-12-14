// =========================================
// NEKKO OS
// Login
// =========================================

const form = document.getElementById("loginForm");

form.addEventListener("submit", async (event) => {

    event.preventDefault();

    const email = document
        .getElementById("email")
        .value
        .trim();

    const password = document
        .getElementById("password")
        .value;

    const button = document.querySelector(
        "#loginForm button[type='submit']"
    );

    try {

        button.disabled = true;
        button.textContent = "Entrando...";

        // ---------------------------------
        // Login
        // ---------------------------------
        
        await Auth.login(email, password);
        
        // Limpa qualquer contexto anterior antes de inicializar a conta atual.
        Storage.clear();
        sessionStorage.clear();
        
        // ---------------------------------
        // Bootstrap
        // ---------------------------------
        
        const result = await Bootstrap.init();

        console.log("===== RESULTADO DO BOOTSTRAP =====");
        console.log("STATUS:", result.status);
        console.log("RESULTADO COMPLETO:", result);
        console.log("==================================");

        switch (result.status) {

            case "LOGIN":

                window.location.href =
                    "../login/login.html";
                break;

            case "BILLING": {
                const target = new URL("../subscription/index.html", location.href);
                const plan = new URLSearchParams(location.search).get("plan");
                if (plan) target.searchParams.set("plan", plan);
                if (new URLSearchParams(location.search).get("cycle") === "annual") target.searchParams.set("cycle", "annual");
                window.location.assign(target.href);
                break;
            }

            case "COMPANY":

                window.location.href =
                    "../company/create.html";
                break;

            case "STORE":

                window.location.href =
                    "../store/create.html";
                break;

            case "MODE_SELECT":

                sessionStorage.setItem(
                    "nekko_mode_context",
                    JSON.stringify({
                        user: result.user,
                        company: result.company,
                        membership: result.membership,
                        stores: result.stores
                    })
                );

                sessionStorage.setItem("nekko_mode_welcome", "1");
                window.location.href =
                    "../mode/index.html";
                break;

            case "READY":

                window.location.href =
                    "../menu/index.html";
                break;

            default:

                throw new Error(
                    "Estado de inicialização inválido."
                );

        }

    }

    catch (error) {

        console.error(error);

        alert(
            error.message ||
            "Não foi possível realizar o login."
        );

    }

    finally {

        button.disabled = false;
        button.textContent = "Entrar";

    }

});

// =========================================
// Criar conta
// =========================================

document
    .getElementById("registerLink")
    .addEventListener("click", (event) => {

        event.preventDefault();

        const registerUrl = new URL("register.html", location.href);
        const selection = new URLSearchParams(location.search);
        for (const key of ["plan", "cycle"]) {
            if (selection.has(key)) registerUrl.searchParams.set(key, selection.get(key));
        }
        window.location.assign(registerUrl.href);

    });

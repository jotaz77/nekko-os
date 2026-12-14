const plan = new URLSearchParams(location.search).get("plan");
const loginUrl = new URL("login.html", location.href);
if (["baixa_demanda", "media_demanda", "alta_demanda"].includes(plan)) loginUrl.searchParams.set("plan", plan);

if (new URLSearchParams(location.search).get("cycle") === "annual") loginUrl.searchParams.set("cycle", "annual");

const form = document.getElementById("registerForm");

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: loginUrl.href }
    });

    if (error) {
        alert(error.message);
        return;
    }

    if (data.session) {
        window.location.assign(loginUrl.href);
        return;
    }

    if (data.user?.identities?.length === 0) {
        alert("Se você já tem uma conta, entre com seu e-mail. Caso a confirmação esteja pendente, procure a mensagem anterior.");
        window.location.assign(loginUrl.href);
        return;
    }

    alert("Confira seu e-mail para confirmar a conta. Depois, entre para escolher ou pagar seu plano.");

    window.location.assign(loginUrl.href);
});

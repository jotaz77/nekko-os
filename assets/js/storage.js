// =========================================
// NEKKO OS
// Storage Service
// =========================================

const Storage = {

    // =====================================
    // USER
    // =====================================

    setUser(user) {

        localStorage.setItem(
            "user",
            JSON.stringify(user)
        );

    },

    getUser() {

        const user = localStorage.getItem("user");

        return user
            ? JSON.parse(user)
            : null;

    },

    // =====================================
    // COMPANY
    // =====================================

    setCompany(company) {

        localStorage.setItem(
            "company",
            JSON.stringify(company)
        );

    },

    getCompany() {

        const company = localStorage.getItem("company");

        return company
            ? JSON.parse(company)
            : null;

    },

    // =====================================
    // STORE
    // =====================================

    setStore(store) {

        localStorage.setItem(
            "store",
            JSON.stringify(store)
        );

    },

    getStore() {

        const store = localStorage.getItem("store");

        return store
            ? JSON.parse(store)
            : null;

    },

    // =====================================
    // ROLE
    // =====================================

    setRole(role) {

        localStorage.setItem(
            "role",
            role
        );

    },

    getRole() {

        return localStorage.getItem("role");

    },

    // =====================================
    // TOKEN
    // =====================================

    setToken(token) {

        localStorage.setItem(
            "token",
            token
        );

    },

    getToken() {

        return localStorage.getItem("token");

    },

    // =====================================
    // CONTEXTO
    // =====================================

    setContext(context) {

        this.setUser(context.user);

        this.setCompany(context.company);

        this.setStore(context.store);

        this.setRole(context.role);

    },

    getContext() {

        const user = this.getUser();
        const company = this.getCompany();
        const store = this.getStore();
        const role = this.getRole();

        if (!user || !company || !role) {

            return null;

        }

        return {

            user,
            company,
            store,
            role

        };

    },

    // =====================================
    // LIMPAR
    // =====================================

    clear() {

        [
            "user",
            "company",
            "store",
            "role",
            "token",
            "company_id",
            "company_name",
            "store_id",
            "store_name"
        ].forEach(key => localStorage.removeItem(key));

        // O contexto de modos é específico da sessão autenticada.
        // Nunca deve sobreviver a logout/troca de conta.
        if (typeof sessionStorage !== "undefined") {
            sessionStorage.removeItem("nekko_mode_context");
        }

    }

};

window.Storage = Storage;

// Use the saved mode only for navigation. Bootstrap still verifies access at the destination.
document.addEventListener("DOMContentLoaded", () => {
    if (Storage.getRole() !== "CEO") return;

    for (const link of document.querySelectorAll("a[href]")) {
        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin || !url.pathname.endsWith("/pages/menu/index.html")) continue;
        url.pathname = url.pathname.replace(/\/index\.html$/, "/ceo/index.html");
        link.href = url.href;
    }
});

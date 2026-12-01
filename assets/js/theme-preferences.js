(function () {
  "use strict";
  const KEY = "nekko_os_theme";
  const valid = ["default", "light"];
  function get() {
    try { const value = localStorage.getItem(KEY); return valid.includes(value) ? value : "default"; }
    catch (_) { return "default"; }
  }
  function apply(value) {
    const theme = valid.includes(value) ? value : "default";
    if (theme === "default") document.documentElement.removeAttribute("data-nekko-theme");
    else document.documentElement.setAttribute("data-nekko-theme", theme);
    document.querySelectorAll("[data-nekko-theme-toggle]").forEach(button => {
      button.setAttribute("aria-pressed", String(theme === "light"));
      button.title = theme === "light" ? "Usar tema padrão" : "Usar tema claro";
    });
    return theme;
  }
  function set(value) {
    const theme = valid.includes(value) ? value : "default";
    try { localStorage.setItem(KEY, theme); } catch (_) {}
    apply(theme);
    return theme;
  }
  apply(get());
  document.addEventListener("DOMContentLoaded", () => {
    apply(get());
    document.querySelectorAll("[data-nekko-theme-toggle]").forEach(button => {
      button.addEventListener("click", () => set(get() === "light" ? "default" : "light"));
    });
  });
  window.addEventListener("storage", event => {
    if (event.key === KEY || event.key === null) apply(get());
  });
  window.NekkoThemePreferences = { get, set, apply };
})();

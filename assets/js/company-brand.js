function showCompanyLogo(brand, value) {
    if (!value) return;
    let url;
    try {
        url = new URL(value, location.origin);
    } catch {
        return;
    }
    if (url.protocol !== "https:" && url.origin !== location.origin) return;

    const logo = brand.querySelector("img");
    const icon = brand.querySelector("svg");
    logo.addEventListener("load", () => {
        logo.hidden = false;
        icon.setAttribute("hidden", "");
    }, { once: true });
    logo.addEventListener("error", () => {
        logo.hidden = true;
        icon.removeAttribute("hidden");
    }, { once: true });
    logo.src = url.href;
}

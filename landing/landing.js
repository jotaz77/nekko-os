const video = document.querySelector("#demo-video");
const placeholder = document.querySelector("#video-placeholder");

video.addEventListener("loadedmetadata", () => {
    if (video.videoWidth && video.videoHeight) {
        video.parentElement.style.setProperty("--demo-ratio", `${video.videoWidth} / ${video.videoHeight}`);
    }
    video.hidden = false;
    placeholder.hidden = true;
}, { once: true });
const demoUrl = "/assets/img/nekko-os-demo.mp4";
const desktop = window.matchMedia("(min-width: 761px)");

if (desktop.matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
            if (!video.hasAttribute("src")) {
                video.src = demoUrl;
            } else {
                video.play().catch(() => {});
            }
        } else {
            video.pause();
        }
    });
    observer.observe(video.parentElement);
} else {
    video.src = demoUrl;
}

const showcase = document.querySelector("#demonstracao");
const tabList = document.querySelector(".tool-tabs");
const tabs = [...tabList.querySelectorAll("[role='tab']")];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const AUTO_MS = 7000;
let current = 0;
let autoTimer = 0;
let autoStopped = reduceMotion.matches;
let showcaseVisible = false;
let paused = false;

function stopProgress() {
    clearTimeout(autoTimer);
    tabList.classList.remove("auto", "paused");
    tabs.forEach(tab => tab.classList.remove("run"));
}

function scheduleAuto() {
    stopProgress();
    if (autoStopped || !showcaseVisible || paused || document.hidden) return;
    tabList.style.setProperty("--auto", `${AUTO_MS}ms`);
    tabList.classList.add("auto");
    void tabs[current].offsetWidth;
    tabs[current].classList.add("run");
    autoTimer = setTimeout(() => activateTab((current + 1) % tabs.length), AUTO_MS);
}

function loadImage(index) {
    const image = panels[index].querySelector("img");
    if (image.dataset.src && !image.hasAttribute("src")) image.src = image.dataset.src;
}

function activateTab(index, moveFocus = false) {
    current = index;
    tabs.forEach((tab, position) => {
        const selected = position === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[position].hidden = !selected;
    });
    loadImage(index);
    if (moveFocus) tabs[index].focus();
    scheduleAuto();
}

tabs.forEach((tab, index) => {
    const image = panels[index].querySelector("img");
    const showPlaceholder = () => {
        image.hidden = true;
        panels[index].querySelector(".media-empty").hidden = false;
    };
    image.addEventListener("error", showPlaceholder);
    if (image.hasAttribute("src") && image.complete && !image.naturalWidth) showPlaceholder();

    tab.addEventListener("click", () => {
        autoStopped = true;
        activateTab(index);
    });
    tab.addEventListener("keydown", event => {
        const steps = {
            ArrowRight: (index + 1) % tabs.length,
            ArrowLeft: (index + tabs.length - 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
        };
        if (!Object.hasOwn(steps, event.key)) return;
        event.preventDefault();
        autoStopped = true;
        activateTab(steps[event.key], true);
    });
});

/* Troca automática de abas: só enquanto a seção está visível e sem interação do visitante */
if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
        showcaseVisible = entry.isIntersecting;
        if (showcaseVisible) panels.forEach((_, index) => loadImage(index));
        scheduleAuto();
    }, { threshold: 0.35 }).observe(showcase);
}
document.addEventListener("visibilitychange", scheduleAuto);
showcase.addEventListener("pointerenter", () => { paused = true; scheduleAuto(); });
showcase.addEventListener("pointerleave", () => { paused = false; scheduleAuto(); });
showcase.addEventListener("focusin", () => { paused = true; scheduleAuto(); });
showcase.addEventListener("focusout", () => { paused = false; scheduleAuto(); });

/* Inclinação sutil da janela, só em telas com mouse */
if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion.matches) {
    showcase.addEventListener("pointermove", event => {
        const windowEl = event.target.closest(".window");
        if (!windowEl) return;
        const box = windowEl.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        windowEl.style.transform = `perspective(1600px) rotateX(${(-y * 2.4).toFixed(2)}deg) rotateY(${(x * 3).toFixed(2)}deg)`;
    });
    showcase.addEventListener("pointerout", event => {
        const windowEl = event.target.closest(".window");
        if (windowEl && !windowEl.contains(event.relatedTarget)) windowEl.style.transform = "";
    });
}

/* Visualização em tela cheia */
const lightbox = document.querySelector("#lightbox");
const lbImage = document.querySelector("#lb-img");
const lbTitle = document.querySelector("#lb-title");
const lbCaption = document.querySelector("#lb-caption");
let lbIndex = 0;

function lightboxShow(index) {
    lbIndex = (index + tabs.length) % tabs.length;
    loadImage(lbIndex);
    const image = panels[lbIndex].querySelector("img");
    lbImage.src = image.src || image.dataset.src;
    lbImage.alt = image.alt;
    lbTitle.textContent = tabs[lbIndex].textContent;
    lbCaption.textContent = panels[lbIndex].querySelector("figcaption").textContent;
}

if (lightbox && typeof lightbox.showModal === "function") {
    const open = () => {
        autoStopped = true;
        stopProgress();
        lightboxShow(current);
        lightbox.showModal();
    };
    panels.forEach(panel => {
        panel.querySelector("[data-expand]").addEventListener("click", open);
        panel.querySelector(".media-frame").addEventListener("click", open);
    });
    lightbox.querySelector(".lb-close").addEventListener("click", () => lightbox.close());
    lightbox.querySelector(".prev").addEventListener("click", () => lightboxShow(lbIndex - 1));
    lightbox.querySelector(".next").addEventListener("click", () => lightboxShow(lbIndex + 1));
    lightbox.addEventListener("click", event => {
        if (event.target === lightbox || event.target.classList.contains("lb-stage")) lightbox.close();
    });
    lightbox.addEventListener("keydown", event => {
        if (event.key === "ArrowLeft") lightboxShow(lbIndex - 1);
        if (event.key === "ArrowRight") lightboxShow(lbIndex + 1);
    });
    lightbox.addEventListener("close", () => activateTab(lbIndex));
} else {
    document.querySelectorAll("[data-expand]").forEach(button => { button.hidden = true; });
}

const planDialog = document.querySelector("#plan-dialog");
if (planDialog && typeof planDialog.showModal === "function") {
    document.querySelectorAll(".plan-link").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            planDialog.showModal();
        });
    });
}

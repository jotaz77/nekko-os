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
    resetTilt();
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

/* Inclinação da galeria pelo mouse */
const tiltPointer = window.matchMedia("(hover: hover) and (pointer: fine)");
let activeTilt = null;

function resetTilt() {
    if (!activeTilt) return;
    cancelAnimationFrame(activeTilt.frame);
    activeTilt.element.classList.remove("is-tilting");
    activeTilt.element.style.removeProperty("transform");
    activeTilt = null;
}

panels.forEach(panel => {
    const element = panel.querySelector(".window");
    if (!element) return;

    panel.addEventListener("pointermove", event => {
        if (event.pointerType !== "mouse" || !tiltPointer.matches || reduceMotion.matches) return;
        if (!activeTilt || activeTilt.element !== element) {
            if (!element.contains(event.target)) return;
            resetTilt();
            const box = element.getBoundingClientRect();
            if (!box.width || !box.height) return;
            activeTilt = { element, box, frame: 0 };
            element.classList.add("is-tilting");
        }

        const tilt = activeTilt;
        tilt.x = event.clientX;
        tilt.y = event.clientY;
        if (tilt.frame) return;
        tilt.frame = requestAnimationFrame(() => {
            tilt.frame = 0;
            const { box, x, y } = tilt;
            const horizontal = Math.max(-1, Math.min(1, 2 * (x - box.left) / box.width - 1));
            const vertical = Math.max(-1, Math.min(1, 2 * (y - box.top) / box.height - 1));
            element.style.transform = `perspective(1400px) rotateX(${-vertical * 3.5}deg) rotateY(${horizontal * 4.5}deg)`;
        });
    }, { passive: true });
    panel.addEventListener("pointerleave", resetTilt);
    panel.addEventListener("pointercancel", resetTilt);
});
window.addEventListener("resize", resetTilt);
window.addEventListener("scroll", resetTilt, { passive: true });
tiltPointer.addEventListener("change", resetTilt);
reduceMotion.addEventListener("change", resetTilt);

/* Visualização em tela cheia */
const lightbox = document.querySelector("#lightbox");
const lbImage = document.querySelector("#lb-img");
const lbTitle = document.querySelector("#lb-title");
const lbCaption = document.querySelector("#lb-caption");
const lbVideo = document.querySelector("#lb-video");
const lbCounter = document.querySelector("#lb-counter");
const openDemo = document.querySelector("#open-demo");
let showingVideo = false;
let lbIndex = 0;

function lightboxShow(index) {
    lbIndex = (index + tabs.length) % tabs.length;
    loadImage(lbIndex);
    const image = panels[lbIndex].querySelector("img");
    lbImage.src = image.src || image.dataset.src;
    lbImage.alt = image.alt;
    lbTitle.textContent = tabs[lbIndex].textContent;
    lbCaption.textContent = panels[lbIndex].querySelector("figcaption").textContent;
    lbCounter.textContent = `${lbIndex + 1} / ${tabs.length}`;
}

if (lightbox && typeof lightbox.showModal === "function") {
    video.addEventListener("loadedmetadata", () => { openDemo.hidden = false; }, { once: true });
    openDemo.addEventListener("click", () => {
        showingVideo = true;
        lightbox.classList.add("video-mode");
        lbImage.hidden = true;
        lbVideo.hidden = false;
        lbTitle.textContent = "Vídeo de demonstração";
        lbCaption.textContent = "Veja o NEKKO OS em ação.";
        lbCounter.textContent = "";
        lbVideo.src = demoUrl;
        lightbox.showModal();
        video.pause();
        lbVideo.play().catch(() => {});
    });
    const open = () => {
        autoStopped = true;
        stopProgress();
        resetTilt();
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
        if (showingVideo) return;
        if (event.key === "ArrowLeft") lightboxShow(lbIndex - 1);
        if (event.key === "ArrowRight") lightboxShow(lbIndex + 1);
    });
    lightbox.addEventListener("close", () => {
        if (!showingVideo) {
            activateTab(lbIndex);
            return;
        }
        showingVideo = false;
        lbVideo.pause();
        lbVideo.removeAttribute("src");
        lbVideo.load();
        lbVideo.hidden = true;
        lbImage.hidden = false;
        lightbox.classList.remove("video-mode");
        video.play().catch(() => {});
    });
} else {
    document.querySelectorAll("[data-expand]").forEach(button => { button.hidden = true; });
}

const planDialog = document.querySelector("#plan-dialog");
if (planDialog && typeof planDialog.showModal === "function") {
    const registerLink = planDialog.querySelector("a.button");
    const loginLink = planDialog.querySelector("a.login");
    const dialogTitle = planDialog.querySelector("#plan-dialog-title");

    document.querySelectorAll('.plan-link').forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            const registerUrl = new URL(link.href);
            const loginUrl = new URL(loginLink.href);
            loginUrl.searchParams.set("plan", registerUrl.searchParams.get("plan"));
            if (registerUrl.searchParams.get("cycle") === "annual") loginUrl.searchParams.set("cycle", "annual");
            else loginUrl.searchParams.delete("cycle");
            registerLink.href = registerUrl.href;
            loginLink.href = loginUrl.href;
            dialogTitle.textContent = link.textContent.trim();
            planDialog.showModal();
        });
    });
}

const reviewExamples = [
    "Ficou muito mais fácil saber em que etapa está cada aparelho.",
    "Agora dá para consultar o histórico antes de responder ao cliente.",
    "O estoque junto das ordens de serviço ajuda na hora de separar peças.",
    "A equipe nova consegue entender o fluxo de atendimento bem rápido.",
    "O painel deixa claro o que foi entregue e o que ainda precisa de atenção.",
    "A ordem de serviço reúne o defeito e os dados do aparelho no mesmo lugar.",
    "A visão por loja facilita comparar o movimento das duas unidades.",
    "É prático encontrar uma OS pelo cliente na hora que ele liga.",
    "A impressão da ordem ajuda a revisar o que combinamos no balcão.",
    "Faz diferença ter o histórico dos consertos que o aparelho já passou.",
    "A lista de ordens abertas facilita organizar as prioridades da semana.",
    "As permissões ajudam cada pessoa a focar no próprio trabalho.",
    "O painel de vendas dá uma visão rápida do movimento do dia.",
    "Fica mais simples acompanhar quais aparelhos já estão prontos.",
    "O cadastro de clientes poupa tempo quando alguém volta à loja.",
    "Registrar o defeito na entrada ajuda muito na hora de repassar ao técnico.",
    "Acompanhamos as filiais pelo painel mesmo sem estar no balcão.",
    "O estoque avisa quando uma peça precisa de reposição.",
    "A tela de ordens facilita encontrar os atendimentos pendentes.",
    "O histórico de vendas ajuda a conferir o fechamento da loja.",
    "Nos atendimentos mais corridos, ter os dados juntos faz diferença.",
    "Separar as ordens por status deixa a fila de trabalho mais clara.",
    "O menu de loja facilita achar as ferramentas que uso todo dia.",
    "Fica mais rápido conferir o que entrou e o que saiu durante a semana.",
    "O recibo de garantia deixa mais claro o serviço que foi feito.",
    "Consigo abrir o painel no celular para conferir o andamento das ordens.",
    "As informações do aparelho e do cliente ficam fáceis de localizar."
];

const track = document.querySelector("#review-track");
const reviewControls = document.querySelector(".review-controls");
const pauseReviews = reviewControls.querySelector('[data-review="pause"]');
const cards = reviewExamples.map(example => {
    const card = document.createElement("li");
    const sample = document.createElement("span");
    const comment = document.createElement("p");
    sample.textContent = "Comentário";
    comment.textContent = example;
    card.append(sample, comment);
    return card;
});
track.append(...cards);
reviewControls.hidden = false;

let reviewPaused = false;
let reviewsVisible = false;
let reviewTimer;
function shiftReviews(direction) {
    const max = track.scrollWidth - track.clientWidth;
    const here = track.scrollLeft;
    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    const next = direction > 0 && here >= max - 2 ? 0
        : direction < 0 && here <= 2 ? max
        : here + direction * step;
    track.scrollTo({ left: next, behavior: reduceMotion.matches ? "auto" : "smooth" });
}
function scheduleReviews() {
    clearInterval(reviewTimer);
    if (!reviewsVisible || reviewPaused || reduceMotion.matches || document.hidden) return;
    reviewTimer = setInterval(() => {
        if (!track.matches(":hover, :focus-within")) shiftReviews(1);
    }, 4200);
}
reviewControls.querySelector('[data-review="prev"]').addEventListener("click", () => shiftReviews(-1));
reviewControls.querySelector('[data-review="next"]').addEventListener("click", () => shiftReviews(1));
pauseReviews.addEventListener("click", () => {
    reviewPaused = !reviewPaused;
    pauseReviews.textContent = reviewPaused ? "Retomar" : "Pausar";
    scheduleReviews();
});
if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
        reviewsVisible = entry.isIntersecting;
        scheduleReviews();
    }).observe(track);
} else {
    pauseReviews.hidden = true;
}
document.addEventListener("visibilitychange", scheduleReviews);
reduceMotion.addEventListener("change", () => {
    pauseReviews.hidden = reduceMotion.matches || !("IntersectionObserver" in window);
    scheduleReviews();
});
if (reduceMotion.matches) pauseReviews.hidden = true;

const supportDialog = document.querySelector("#support-dialog");
if (supportDialog && typeof supportDialog.showModal === "function") {
    document.querySelectorAll("[data-open-support]").forEach(link => {
        link.setAttribute("aria-haspopup", "dialog");
        link.setAttribute("aria-controls", supportDialog.id);
        link.addEventListener("click", event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            supportDialog.showModal();
        });
    });
}

const billingCycle = document.querySelector(".billing-cycle");
if (billingCycle) {
    const choices = billingCycle.querySelectorAll("[data-billing-cycle]");
    const cycleContent = document.querySelectorAll("[data-show-cycle]");
    billingCycle.addEventListener("click", event => {
        const selected = event.target.closest("[data-billing-cycle]");
        if (!selected) return;

        const cycle = selected.dataset.billingCycle;
        choices.forEach(choice => choice.setAttribute("aria-pressed", String(choice === selected)));
        cycleContent.forEach(item => { item.hidden = item.dataset.showCycle !== cycle; });
    });
    billingCycle.hidden = false;
}

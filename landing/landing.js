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

const tabs = [...document.querySelectorAll(".tool-tabs [role='tab']")];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));

function activateTab(index, moveFocus = false) {
    tabs.forEach((tab, position) => {
        const selected = position === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[position].hidden = !selected;
    });

    const image = panels[index].querySelector("img");
    if (image.dataset.src && !image.hasAttribute("src")) image.src = image.dataset.src;
    if (moveFocus) tabs[index].focus();
}

tabs.forEach((tab, index) => {
    const image = panels[index].querySelector("img");
    const showPlaceholder = () => {
        image.hidden = true;
        panels[index].querySelector(".media-empty").hidden = false;
    };
    image.addEventListener("error", showPlaceholder);
    if (image.hasAttribute("src") && image.complete && !image.naturalWidth) showPlaceholder();

    tab.addEventListener("click", () => activateTab(index));
    tab.addEventListener("keydown", event => {
        const steps = {
            ArrowRight: (index + 1) % tabs.length,
            ArrowLeft: (index + tabs.length - 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
        };
        if (!Object.hasOwn(steps, event.key)) return;
        event.preventDefault();
        activateTab(steps[event.key], true);
    });
});

const planDialog = document.querySelector("#plan-dialog");
if (planDialog && typeof planDialog.showModal === "function") {
    document.querySelectorAll(".plan-link").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            planDialog.showModal();
        });
    });
}

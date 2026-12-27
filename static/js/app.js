let toastTimer;

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.hidden = false;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, 3000);
}

document.addEventListener("DOMContentLoaded", () => {
    if (window.lucide) {
        lucide.createIcons();
    }


    document.querySelectorAll("[data-module]").forEach(button => {
        button.addEventListener("click", () => {
            showToast(
                `${button.dataset.module} is coming in the next development phase.`
            );
        });
    });

    const menuToggle = document.getElementById("menu-toggle");
    const sidebar = document.getElementById("sidebar");

    menuToggle?.addEventListener("click", event => {
        event.stopPropagation();
        sidebar?.classList.toggle("open");
    });

    document.addEventListener("click", event => {
        if (
            sidebar?.classList.contains("open") &&
            !sidebar.contains(event.target) &&
            !menuToggle?.contains(event.target)
        ) {
            sidebar.classList.remove("open");
        }
    });
});

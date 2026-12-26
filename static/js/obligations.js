(() => {
    "use strict";

    const supportedStatuses = Object.freeze([
        "pending",
        "in_progress",
        "completed",
        "cancelled"
    ]);

    let activeFilter = "all";

    function initializeWorkspace() {
        const workspace = document.getElementById("ob-task-list");

        if (!workspace) return;

        const filters = document.querySelectorAll(".ob-filter");

        filters.forEach(button => {
            button.addEventListener("click", () => {
                const selected = button.dataset.status;

                if (
                    selected !== "all" &&
                    !supportedStatuses.includes(selected)
                ) {
                    return;
                }

                activeFilter = selected;

                filters.forEach(filter => {
                    const isActive =
                        filter.dataset.status === activeFilter;

                    filter.classList.toggle("active", isActive);
                    filter.setAttribute(
                        "aria-pressed",
                        String(isActive)
                    );
                });
            });
        });

        if (window.lucide) {
            window.lucide.createIcons();
        }

        console.info("NoticeDone obligations workspace initialized.");
    }

    document.addEventListener(
        "DOMContentLoaded",
        initializeWorkspace
    );
})();

(() => {
    "use strict";

    const byId = id => document.getElementById(id);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    const setText = (id, value) => {
        const element = byId(id);
        if (element) element.textContent = value;
    };

    const priority = task =>
        String(task.effective_priority || task.priority || "normal")
            .toLowerCase();

    const isActive = task =>
        ["pending", "in_progress"].includes(task.status);

    const hasDays = task =>
        Number.isFinite(task.days_remaining);

    const isOverdue = task =>
        hasDays(task) && task.days_remaining < 0;

    const isDueSoon = task =>
        hasDays(task) &&
        task.days_remaining >= 0 &&
        task.days_remaining <= 7;

    const needsAttention = task =>
        isOverdue(task) ||
        isDueSoon(task) ||
        ["high", "urgent", "critical"].includes(priority(task));

    const priorityRank = task => ({
        critical: 4,
        urgent: 4,
        high: 3,
        medium: 2,
        normal: 2,
        low: 1
    })[priority(task)] || 0;

    function sortTasks(tasks) {
        return [...tasks].sort((a, b) =>
            Number(isOverdue(b)) - Number(isOverdue(a)) ||
            priorityRank(b) - priorityRank(a) ||
            (hasDays(a) ? a.days_remaining : Infinity) -
            (hasDays(b) ? b.days_remaining : Infinity) ||
            Number(b.status === "in_progress") -
            Number(a.status === "in_progress")
        );
    }

    function renderRecommendation(tasks) {
        const next = sortTasks(tasks)[0];

        if (!next) {
            setText("next-action-title", "You're all caught up.");
            setText(
                "next-action-description",
                "No active accepted obligations. Upload or review a document to get started."
            );
            return;
        }

        setText("next-action-title", next.title || "Untitled obligation");

        const actions = Array.isArray(next.required_actions)
            ? next.required_actions
            : [];

        setText(
            "next-action-description",
            actions[0] ||
            next.description ||
            "Review this obligation and take your next step."
        );
    }

    function renderQueue(tasks) {
        const list = byId("task-list");

        if (!tasks.length) {
            list.innerHTML =
                "<p>No active obligations in your action queue.</p>";
            return;
        }

        list.innerHTML = sortTasks(tasks).slice(0, 5).map(task => {
            const level = priority(task);

            const cssPriority =
                ["urgent", "critical"].includes(level)
                    ? "urgent"
                    : level === "high" ? "high" : "normal";

            const deadline = task.deadline ||
                task.deadline_text ||
                "No deadline specified";

            const status = task.status === "in_progress"
                ? "In progress"
                : "Pending";

            return `
                <div class="task-row">
                    <i data-lucide="circle"></i>
                    <div class="task-info">
                        <h3>${escapeHTML(task.title)}</h3>
                        <p>${escapeHTML(status)} · ${escapeHTML(deadline)}</p>
                    </div>
                    <span class="priority ${cssPriority}">
                        ${escapeHTML(level.charAt(0).toUpperCase() + level.slice(1))}
                    </span>
                </div>
            `;
        }).join("");
    }

    function renderInsights(tasks) {
        const overdue = tasks.filter(isOverdue).length;
        const dueSoon = tasks.filter(isDueSoon).length;

        const high = tasks.filter(task =>
            ["high", "urgent", "critical"].includes(priority(task))
        ).length;

        const insights = [];

        if (overdue) {
            insights.push({
                style: "warning",
                icon: "alert-triangle",
                title: `${overdue} overdue obligation(s)`,
                description: "Review obligations whose deadlines have passed."
            });
        }

        if (dueSoon) {
            insights.push({
                style: "warning",
                icon: "calendar-days",
                title: `${dueSoon} obligation(s) due soon`,
                description: "These obligations are due within the next seven days."
            });
        }

        if (high) {
            insights.push({
                style: "warning",
                icon: "alert-circle",
                title: `${high} high-priority obligation(s)`,
                description: "Give these obligations additional attention."
            });
        }

        if (!insights.length) {
            insights.push({
                style: "positive",
                icon: "check-circle",
                title: "No priority alerts",
                description: "No active overdue, upcoming or high-priority obligations were identified."
            });
        }

        byId("dashboard-insights").innerHTML =
            insights.map(item => `
                <div class="insight ${item.style}">
                    <i data-lucide="${item.icon}"></i>
                    <div>
                        <h3>${escapeHTML(item.title)}</h3>
                        <p>${escapeHTML(item.description)}</p>
                    </div>
                </div>
            `).join("");
    }

    function renderObligations(records) {
        const tasks = records.filter(
            task => task.review_status === "accepted"
        );

        const active = tasks.filter(isActive);
        const completed = tasks.filter(
            task => task.status === "completed"
        ).length;

        const eligible = tasks.filter(
            task => task.status !== "cancelled"
        ).length;

        const progress = eligible
            ? Math.round(completed / eligible * 100)
            : 0;

        setText("total-count", tasks.length);
        setText("due-count", active.filter(isDueSoon).length);
        setText("attention-count", active.filter(needsAttention).length);
        setText("completed-count", completed);
        setText("progress-label", `${progress}%`);

        byId("progress-fill").style.width = `${progress}%`;

        renderRecommendation(active);
        renderQueue(active);
        renderInsights(active);
    }

    function renderDocuments(records) {
        const container = byId("recent-documents");

        if (!records.length) {
            container.innerHTML = "<p>No saved documents yet.</p>";
            return;
        }

        container.innerHTML = records.slice(0, 3).map(doc => `
            <article class="document-card">
                <i data-lucide="file-text"></i>
                <div>
                    <h3>${escapeHTML(
                        doc.document_title ||
                        doc.filename ||
                        "Untitled document"
                    )}</h3>
                    <p>${escapeHTML(
                        doc.document_type || "Saved document"
                    )}</p>
                </div>
            </article>
        `).join("");
    }

    async function loadDashboard() {
        const feedback = byId("dashboard-feedback");

        const [tasks, documents] = await Promise.allSettled([
            window.NoticeDoneAPI.getAcceptedObligations(),
            window.NoticeDoneAPI.getDocumentHistory()
        ]);

        const errors = [];

        if (tasks.status === "fulfilled") {
            renderObligations(tasks.value);
        } else {
            errors.push("Could not load obligations.");

            setText("next-action-title", "Workspace unavailable");
            setText(
                "next-action-description",
                "Refresh the page to try again."
            );

            setText("task-list", "Unable to retrieve obligations.");
            setText("dashboard-insights", "Task insights unavailable.");
        }

        if (documents.status === "fulfilled") {
            renderDocuments(documents.value);
        } else {
            errors.push("Could not load documents.");
            setText("recent-documents", "Document history unavailable.");
        }

        feedback.textContent = errors.join(" ");
        feedback.setAttribute(
            "role",
            errors.length ? "alert" : "status"
        );

        if (window.lucide) window.lucide.createIcons();
    }

    document.addEventListener("DOMContentLoaded", () => {
        if (byId("task-list")) loadDashboard();
    });
})();

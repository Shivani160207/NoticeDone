(() => {
    "use strict";

    const statusLabels = {
        pending: "Pending",
        in_progress: "In progress",
        completed: "Completed",
        cancelled: "Cancelled"
    };

    let obligations = [];
    let documentsById = new Map();
    let activeFilter = "all";
    let loading = false;
    let loaded = false;
    let saving = false;
    const taskErrors = new Map();

    const byId = id => document.getElementById(id);

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );
    }

    function formatLabel(value) {
        return String(value || "Not specified")
            .replace(/_/g, " ")
            .replace(/\b\w/g, char => char.toUpperCase());
    }

    function refreshIcons() {
        window.lucide?.createIcons();
    }

    function setFeedback(message = "", isError = false) {
        const feedback = byId("ob-feedback");

        feedback.textContent = message;
        feedback.classList.toggle("ob-error", isError);
        feedback.setAttribute(
            "role",
            isError ? "alert" : "status"
        );
    }

    function renderCounters() {
        byId("ob-total").textContent = obligations.length;

        byId("ob-pending").textContent =
            obligations.filter(
                item => item.status === "pending"
            ).length;

        byId("ob-progress").textContent =
            obligations.filter(
                item => item.status === "in_progress"
            ).length;

        byId("ob-completed").textContent =
            obligations.filter(
                item => item.status === "completed"
            ).length;
    }

    function renderEmpty(title, description, icon = "clipboard-list") {
        byId("ob-task-list").innerHTML = `
            <div class="ob-workspace-empty">
                <i data-lucide="${icon}"></i>
                <h3>${escapeHTML(title)}</h3>
                <p>${escapeHTML(description)}</p>
            </div>
        `;

        refreshIcons();
    }

    function renderTaskActions(item) {
        const actions = {
            pending: [
                ["in_progress", "Start task"],
                ["completed", "Mark completed"],
                ["cancelled", "Cancel task"]
            ],
            in_progress: [
                ["completed", "Mark completed"],
                ["pending", "Move to pending"],
                ["cancelled", "Cancel task"]
            ],
            completed: [
                ["pending", "Reopen task"]
            ],
            cancelled: [
                ["pending", "Reopen task"]
            ]
        };

        const available = actions[item.status] || [];
        const error = taskErrors.get(item.obligation_id);

        return `
            <div class="ob-live-actions">
                ${available.map(([status, label]) => `
                    <button
                        type="button"
                        class="ob-task-action"
                        data-task-id="${escapeHTML(item.obligation_id)}"
                        data-next-status="${escapeHTML(status)}"
                        ${saving || loading ? "disabled" : ""}
                    >
                        ${escapeHTML(label)}
                    </button>
                `).join("")}
            </div>

            ${error ? `
                <div class="obligation-inline-error" role="alert">
                    ${escapeHTML(error)}
                </div>
            ` : ""}
        `;
    }

    function renderTask(item) {
        const priority = item.effective_priority
            || item.priority
            || "unspecified";

        const actions = Array.isArray(item.required_actions)
            ? item.required_actions
            : [];

        const deadline = item.deadline
            || item.deadline_text
            || "No deadline specified";

        const status = statusLabels[item.status]
            || formatLabel(item.status);

        const urgency = formatLabel(item.urgency);

        const sourceDocument =
            documentsById.get(item.document_id);

        const sourceTitle =
            sourceDocument?.document_title ||
            sourceDocument?.filename ||
            "Source document details unavailable";

        const priorityClass =
            ["high", "medium", "low"].includes(priority)
                ? priority
                : "neutral";

        const showUrgency =
            item.urgency &&
            item.urgency !== "no_deadline";

        return `
            <article class="ob-live-card">

                <div class="ob-live-card-top">
                    <span class="ob-live-tag">
                        ${escapeHTML(status)}
                    </span>

                    <span class="ob-live-tag ob-priority-${priorityClass}">
                        ${escapeHTML(formatLabel(priority))} priority
                    </span>
                </div>

                <h3>${escapeHTML(item.title || "Untitled obligation")}</h3>

                <p class="ob-live-description">
                    ${escapeHTML(item.description)}
                </p>

                <div class="ob-live-source">
                    <i data-lucide="file-text"></i>
                    <div>
                        <small>Source document</small>
                        <strong>${escapeHTML(sourceTitle)}</strong>
                    </div>
                </div>

                <div class="ob-live-meta">
                    <span>
                        <i data-lucide="calendar"></i>
                        ${escapeHTML(deadline)}
                    </span>

                    ${showUrgency ? `
                        <span>
                            <i data-lucide="clock"></i>
                            ${escapeHTML(urgency)}
                        </span>
                    ` : ""}
                </div>

                ${Number.isFinite(item.days_remaining) ? `
                    <p class="ob-live-description">
                        ${item.days_remaining < 0
                            ? `${Math.abs(item.days_remaining)} days overdue`
                            : `${item.days_remaining} days remaining`}
                    </p>
                ` : ""}

                ${actions.length ? `
                    <div class="ob-live-requirements">
                        <h4>Required actions</h4>
                        <ul>
                            ${actions.map(action => `
                                <li>${escapeHTML(action)}</li>
                            `).join("")}
                        </ul>
                    </div>
                ` : ""}

                ${item.source_evidence ? `
                    <details class="ob-live-evidence">
                        <summary>View source evidence</summary>
                        <p>${escapeHTML(item.source_evidence)}</p>
                    </details>
                ` : ""}

                ${renderTaskActions(item)}

            </article>
        `;
    }

    function renderTasks() {
        if (!loaded) return;

        const filtered = activeFilter === "all"
            ? obligations
            : obligations.filter(
                item => item.status === activeFilter
            );

        if (!filtered.length) {
            renderEmpty(
                obligations.length
                    ? "No matching obligations"
                    : "No accepted obligations yet",
                obligations.length
                    ? "Try selecting another status filter."
                    : "Review and accept obligations from your documents."
            );

            return;
        }

        byId("ob-task-list").innerHTML =
            filtered.map(renderTask).join("");

        refreshIcons();
    }

    async function loadObligations() {
        if (loading || saving) return;

        loading = true;
        byId("ob-refresh").disabled = true;

        setFeedback("Loading accepted obligations...");
        renderTasks();

        if (!loaded) {
            renderEmpty(
                "Loading your obligations",
                "Retrieving your saved tasks.",
                "loader"
            );
        }

        try {
            const [records, history] = await Promise.all([
                window.NoticeDoneAPI.getAcceptedObligations(),
                window.NoticeDoneAPI.getDocumentHistory()
                    .then(records => ({ records, failed: false }))
                    .catch(() => ({ records: [], failed: true }))
            ]);

            if (!history.failed) {
                documentsById = new Map(
                    history.records.map(document => [
                        document.document_id,
                        document
                    ])
                );
            }

            obligations = records.filter(
                item => item.review_status === "accepted"
            );

            loaded = true;

            renderCounters();
            renderTasks();

            setFeedback(
                `${obligations.length} accepted obligation(s) loaded.` +
                (history.failed
                    ? " Source document details could not be refreshed."
                    : "")
            );

        } catch (error) {
            setFeedback(
                `Unable to load obligations. ${error.message}`,
                true
            );

            if (!loaded) {
                renderEmpty(
                    "Unable to load obligations",
                    "Use Refresh to try again.",
                    "alert-circle"
                );
            }

        } finally {
            loading = false;
            byId("ob-refresh").disabled = false;
            renderTasks();
        }
    }

    async function changeTaskStatus(id, nextStatus) {
        if (saving || loading) return;

        const item = obligations.find(
            task => task.obligation_id === id
        );

        if (!item || !Object.hasOwn(statusLabels, nextStatus)) {
            return;
        }

        if (item.status === nextStatus) return;

        if (
            nextStatus === "cancelled" &&
            !window.confirm("Cancel this task? You can reopen it later.")
        ) return;

        saving = true;
        taskErrors.delete(id);
        byId("ob-refresh").disabled = true;

        setFeedback("Saving task status...");
        renderTasks();

        try {
            const result =
                await window.NoticeDoneAPI.updateTaskStatus(
                    id,
                    nextStatus
                );

            if (
                result.obligation_id !== id ||
                result.status !== nextStatus
            ) {
                throw new Error(
                    "Unexpected server response. Refresh to verify the saved status."
                );
            }

            item.status = result.status;

            renderCounters();

            setFeedback(
                `Task updated: ${statusLabels[item.status]}.`
            );

        } catch (error) {
            const message =
                `Could not update task. ${error.message}`;

            taskErrors.set(id, message);
            setFeedback(message, true);

        } finally {
            saving = false;
            byId("ob-refresh").disabled = false;
            renderTasks();
        }
    }

    function initializeWorkspace() {
        if (!byId("ob-task-list")) return;

        const filters =
            document.querySelectorAll(".ob-filter");

        filters.forEach(button => {
            button.addEventListener("click", () => {
                const selected = button.dataset.status;

                if (
                    selected !== "all" &&
                    !Object.hasOwn(statusLabels, selected)
                ) return;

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

                renderTasks();
            });
        });

        byId("ob-refresh").addEventListener(
            "click",
            loadObligations
        );

        byId("ob-task-list").addEventListener(
            "click",
            event => {
                const button = event.target.closest(
                    ".ob-task-action"
                );

                if (!button || button.disabled) return;

                changeTaskStatus(
                    button.dataset.taskId,
                    button.dataset.nextStatus
                );
            }
        );

        loadObligations();
    }

    document.addEventListener(
        "DOMContentLoaded",
        initializeWorkspace
    );
})();

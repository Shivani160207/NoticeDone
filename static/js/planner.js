(function () {
    "use strict";

    const byId = id => document.getElementById(id);

    let loading = false;

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    const formatLabel = value =>
        String(value || "Unknown")
            .replace(/_/g, " ")
            .replace(/^./, char => char.toUpperCase());

    function formatDeadline(task) {
        const value = task.deadline;

        if (typeof value === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(value)) {
            const date = new Date(value + "T00:00:00Z");

            if (!Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value) {
                return new Intl.DateTimeFormat("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC"
                }).format(date);
            }
        }

        return value || task.deadline_text ||
            "No deadline specified";
    }

    function hasInheritedPriority(task) {
        return Array.isArray(task.priority_inherited_from) &&
            task.priority_inherited_from.length > 0;
    }

    function setCounter(id, value, warning = false) {
        setText(id, value);

        const card = byId(id).closest(".stat-card");

        if (card) {
            card.classList.toggle(
                "attention", warning && value > 0
            );
            card.classList.toggle(
                "planner-clear", warning && value === 0
            );
        }
    }

    function setText(id, value) {
        byId(id).textContent = value;
    }

    function setFeedback(message, error = false) {
        const element = byId("planner-feedback");

        element.textContent = message;
        element.classList.toggle("planner-error", error);
        element.setAttribute("role", error ? "alert" : "status");
    }

    function refreshIcons() {
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    function tag(label, type = "") {
        const allowed = [
            "high", "overdue", "blocked", "ready"
        ];

        const safeType = allowed.includes(type) ? type : "";

        return `
            <span class="planner-tag ${safeType}">
                ${escapeHTML(label)}
            </span>
        `;
    }

    function renderCounters(plan) {
        setCounter("planner-ready", plan.ready.length);
        setCounter("planner-blocked", plan.blocked.length, true);
        setCounter("planner-total", plan.sequence.length);
        setCounter("planner-unresolved", plan.unscheduled.length, true);
    }

    function renderRecommendation(plan) {
        const task = plan.recommended;

        const meta = byId("planner-next-meta");
        const reasons = byId("planner-next-reasons");

        meta.innerHTML = "";
        reasons.innerHTML = "";

        if (!task) {
            if (plan.summary.active === 0) {
                setText(
                    "planner-next-title",
                    "You're all caught up."
                );

                setText(
                    "planner-next-description",
                    "There are no active accepted obligations to plan."
                );
            } else {
                setText(
                    "planner-next-title",
                    "Let's resolve your prerequisites."
                );

                setText(
                    "planner-next-description",
                    "Your active obligations are currently blocked."
                );
            }

            return;
        }

        setText("planner-next-title", task.title);

        const actions = Array.isArray(task.required_actions)
            ? task.required_actions
            : [];

        const normalizeText = value =>
            String(value || "").trim().toLowerCase()
                .replace(/\s+/g, " ")
                .replace(/[.!?]+$/, "");

        const description = [task.description, ...actions]
            .find(value =>
                typeof value === "string" &&
                value.trim() &&
                normalizeText(value) !== normalizeText(task.title)
            );

        setText(
            "planner-next-description",
            description || (
                hasInheritedPriority(task)
                    ? "Complete this prerequisite to help move dependent obligations forward."
                    : "This is your highest-ranked actionable obligation."
            )
        );

        const priority =
            task.effective_priority || task.priority;

        meta.innerHTML = [
            tag("Ready to act", "ready"),
            tag(formatLabel(task.urgency), task.urgency),
            tag(`${formatLabel(priority)} priority`, priority),
            hasInheritedPriority(task)
                ? tag("Dependency priority", "ready")
                : ""
        ].join("");

        const unlocks = plan.blocked.filter(item =>
            item.prerequisite_ids.includes(task.obligation_id)
        );

        const explanation = [
            ...task.reasons,
            "No unfinished prerequisites."
        ];

        if (unlocks.length) {
            explanation.push(
                `Completing this resolves a prerequisite for ` +
                `${unlocks.length} other ${unlocks.length === 1 ? "obligation" : "obligations"}.`
            );
        }

        reasons.innerHTML = explanation.map(reason =>
            `<li>${escapeHTML(reason)}</li>`
        ).join("");
    }

    function renderSequence(plan) {
        const container = byId("planner-sequence");

        if (!plan.sequence.length) {
            container.innerHTML = `
                <p class="planner-empty">
                    No actions can currently be sequenced.
                </p>
            `;
            return;
        }

        const readyIds = new Set(
            plan.ready.map(task => task.obligation_id)
        );

        container.innerHTML = plan.sequence.map(task => {
            const ready = readyIds.has(task.obligation_id);

            const priority =
                task.effective_priority || task.priority;

            const deadline = formatDeadline(task);

            return `
                <article class="planner-step">
                    <div class="planner-step-number">
                        ${task.position}
                    </div>

                    <div class="planner-step-content">
                        <h3>${escapeHTML(task.title)}</h3>

                        <p>${escapeHTML(deadline)}</p>

                        <div class="planner-tags">
                            ${tag(
                                ready
                                    ? "Ready to act"
                                    : "After prerequisites",
                                ready ? "ready" : "blocked"
                            )}

                            ${tag(
                                `${formatLabel(priority)} priority`,
                                priority
                            )}
                            ${hasInheritedPriority(task)
                                ? tag("Dependency priority", "ready")
                                : ""}
                        </div>

                        <p>
                            ${escapeHTML(task.reasons.join(" "))}
                        </p>
                    </div>
                </article>
            `;
        }).join("");
    }

    function renderBlocked(plan) {
        const container = byId("planner-waiting");

        if (!plan.blocked.length) {
            container.innerHTML = `
                <p class="planner-empty">
                    No blocked obligations.
                    Your active tasks have no unfinished
                    or unresolved prerequisites.
                </p>
            `;
            return;
        }

        const unresolvedIds = new Set(
            plan.unscheduled.map(task => task.obligation_id)
        );

        container.innerHTML = plan.blocked.map(task => `
            <article class="planner-waiting-card">
                <h3>${escapeHTML(task.title)}</h3>

                <div class="planner-tags">
                    ${tag(
                        unresolvedIds.has(task.obligation_id)
                            ? "Needs resolution"
                            : "Waiting for prerequisite",
                        "blocked"
                    )}
                </div>

                <ul>
                    ${task.reasons.map(reason =>
                        `<li>${escapeHTML(reason)}</li>`
                    ).join("")}
                </ul>
            </article>
        `).join("");
    }

    function renderPlan(plan) {
        renderCounters(plan);
        renderRecommendation(plan);
        renderSequence(plan);
        renderBlocked(plan);
        refreshIcons();
    }

    function clearPlan() {
        [
            "planner-ready",
            "planner-blocked",
            "planner-total",
            "planner-unresolved"
         ].forEach(id => {
            setText(id, "—");
            byId(id).closest(".stat-card")?.classList.remove(
                "attention", "planner-clear"
            );
        });

        setText(
            "planner-next-title",
            "Plan unavailable"
        );

        setText(
            "planner-next-description",
            "Refresh the plan to retrieve your obligations."
        );

        [
            "planner-next-meta",
            "planner-next-reasons",
            "planner-sequence",
            "planner-waiting"
        ].forEach(id => {
            byId(id).replaceChildren();
        });
    }

    async function loadPlan() {
        if (loading) return;

        loading = true;

        const refresh = byId("planner-refresh");

        refresh.disabled = true;

        setFeedback("Preparing your action plan...");
        window.NoticeDoneDailyUI?.clear(
            "Refreshing your daily plan..."
        );


        try {
            if (!window.NoticeDoneAPI ||
                !window.NoticeDonePlanner) {
                throw new Error("Planner modules unavailable.");
            }

            const records =
                await window.NoticeDoneAPI.getAcceptedObligations();

            const plan =
                window.NoticeDonePlanner.buildPlan(records);

            renderPlan(plan);

            try {
                window.NoticeDoneDailyUI?.update(plan);
            } catch (dailyError) {
                console.error("Daily Planner:", dailyError);
                window.NoticeDoneDailyUI?.clear(
                    "Daily planning is temporarily unavailable."
                );
            }


            setFeedback("");

        } catch (error) {
            console.error("Smart Planner:", error);

            clearPlan();
            window.NoticeDoneDailyUI?.clear();


            setFeedback(
                "Unable to load your action plan. " +
                "Please check your connection and try again.",
                true
            );

        } finally {
            loading = false;
            refresh.disabled = false;
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const refresh = byId("planner-refresh");

        if (!refresh) return;

        refresh.addEventListener("click", loadPlan);

        loadPlan();
    });

})();

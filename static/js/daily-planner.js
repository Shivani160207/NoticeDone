(function () {
    "use strict";

    const byId = id => document.getElementById(id);

    let store = null;
    let state = null;
    let basePlan = null;
    let initialized = false;
    let persistenceWarning = "";

    const guidance = {
        gentle: "Take manageable steps and allow yourself breaks.",
        balanced: "Maintain a realistic and manageable workload.",
        focused: "Use your available time for important obligations."
    };

    function setText(id, value) {
        byId(id).textContent = value;
    }

    function feedback(message, error = false) {
        const element = byId("daily-feedback");

        element.textContent = message;
        element.classList.toggle("daily-error", error);
    }

    function formatLabel(value) {
        return String(value || "Unknown")
            .replace(/_/g, " ")
            .replace(/^./, character => character.toUpperCase());
    }

    function planningLabel(task) {
        const original = task.urgency === "no_deadline"
            ? "No deadline specified"
            : formatLabel(task.urgency);

        const urgent = ["overdue", "due_today", "due_soon"];

        if (
            Array.isArray(task.priority_inherited_from) &&
            task.priority_inherited_from.length > 0
        ) {
            if (urgent.includes(task.planning_urgency) &&
                !urgent.includes(task.urgency)) {
                return original + " · Supports an urgent obligation";
            }

            return original + " · Dependency priority";
        }

        return original;
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);

        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;

        return node;
    }

    function emptyMessage(container, message) {
        container.append(
            element("p", "planner-empty", message)
        );
    }

    function syncPresets() {
        const minutes = Number(byId("daily-minutes").value);

        document.querySelectorAll(
            "#daily-planner [data-minutes]"
        ).forEach(button => {
            button.setAttribute(
                "aria-pressed",
                String(Number(button.dataset.minutes) === minutes)
            );
        });
    }

    function syncControls() {
        byId("daily-minutes").value =
            state.preferences.availableMinutes;

        document.querySelectorAll(
            'input[name="daily-energy"]'
        ).forEach(input => {
            input.checked =
                input.value === state.preferences.energy;
        });

        setText(
            "daily-energy-guidance",
            guidance[state.preferences.energy]
        );

        syncPresets();
    }

    function setControlsEnabled(enabled) {
        byId("daily-form")
            .querySelectorAll("input, button")
            .forEach(control => {
                control.disabled = !enabled;
            });
    }

    function renderEstimates() {
        const container = byId("daily-estimates");

        container.replaceChildren();

        if (!basePlan || !basePlan.ready.length) {
            emptyMessage(
                container,
                "No actionable obligations need estimates right now."
            );
            return;
        }

        for (const task of basePlan.ready) {
            const row = element("div", "daily-estimate-row");
            const info = element("div", "daily-estimate-info");

            info.append(
                element("strong", "", task.title || "Untitled obligation"),
                element("p", "", planningLabel(task))
            );

            const label = element("label", "daily-estimate-input");
            const input = element("input");

            input.type = "number";
            input.min = "1";
            input.max = "1440";
            input.step = "1";
            input.placeholder = "—";
            input.dataset.obligationId = task.obligation_id;

            input.setAttribute(
                "aria-label",
                `Estimated minutes for ${task.title}`
            );

            input.value =
                state.estimates[task.obligation_id] ?? "";

            label.append(input, document.createTextNode("min"));
            row.append(info, label);
            container.append(row);
        }
    }

    function renderTaskList(id, tasks, emptyText) {
        const container = byId(id);

        container.replaceChildren();

        if (!tasks.length) {
            emptyMessage(container, emptyText);
            return;
        }

        for (const task of tasks) {
            const card = element("article", "daily-task");

            card.append(
                element("strong", "", task.title || "Untitled obligation")
            );

            const meta = element("div", "daily-task-meta");

            meta.append(
                element("span", "", planningLabel(task))
            );

            if (Number.isInteger(task.estimated_minutes)) {
                meta.append(
                    element(
                        "span",
                        "",
                        `${task.estimated_minutes} min`
                    )
                );
            }

            card.append(meta);

            const reasons = task.attention_reason
                ? [task.attention_reason]
                : task.daily_reason
                    ? [task.daily_reason]
                    : Array.isArray(task.reasons)
                        ? task.reasons
                        : [];

            for (const reason of reasons) {
                card.append(element("p", "", reason));
            }

            container.append(card);
        }
    }

    function renderDailyPlan(result) {
        const summary = result.summary;

        setText(
            "daily-allocated",
            `${summary.allocatedMinutes} min`
        );

        setText(
            "daily-remaining",
            `${summary.remainingMinutes} min`
        );

        setText("daily-focus-count", summary.focusCount);

        const percentage = Math.round(
            summary.allocatedMinutes /
            summary.availableMinutes * 100
        );

        byId("daily-progress-bar").value = percentage;

        setText("daily-progress-text", `${percentage}%`);

        setText(
            "daily-energy-guidance",
            result.energyGuidance
        );

        renderTaskList(
            "daily-focus-list",
            result.focusToday,
            "Nothing scheduled yet. Add task estimates or adjust your available time."
        );

        renderTaskList(
            "daily-later-list",
            result.later,
            "No additional actionable tasks outside today's plan."
        );

        renderTaskList(
            "daily-estimate-list",
            result.needsEstimate,
            "All actionable tasks have estimates."
        );

        renderTaskList(
            "daily-blocked-list",
            result.blocked,
            "No blocked obligations."
        );

        renderTaskList(
            "daily-urgent-list",
            result.urgentAttention,
            "No urgent obligations outside your plan."
        );

        byId("daily-urgent-section").hidden =
            result.urgentAttention.length === 0;

        byId("daily-results").hidden = false;
    }

    function collectState() {
        const engine = window.NoticeDoneDailyPlanner;

        const preferences = engine.normalizePreferences({
            availableMinutes: byId("daily-minutes").value,
            energy: document.querySelector(
                'input[name="daily-energy"]:checked'
            )?.value
        });

        const estimates = { ...state.estimates };

        document.querySelectorAll(
            "#daily-estimates input[data-obligation-id]"
        ).forEach(input => {
            const id = input.dataset.obligationId;

            if (!input.value.trim()) {
                delete estimates[id];
                return;
            }

            const minutes = engine.validateMinutes(
                input.value,
                1440
            );

            if (minutes === null) {
                throw new RangeError(
                    "Task estimates must be whole minutes between 1 and 1440."
                );
            }

            estimates[id] = minutes;
        });

        return {
            version: 1,
            preferences,
            estimates
        };
    }

    function markDirty() {
        byId("daily-results").hidden = true;

        feedback(
            "Build your daily plan to apply these changes."
        );
    }

    function buildPlan(event) {
        if (event) event.preventDefault();
        if (!basePlan) return;

        try {
            const nextState = collectState();

            const result =
                window.NoticeDoneDailyPlanner.buildDailyPlan(
                    basePlan,
                    nextState.preferences,
                    nextState.estimates
                );

            const saved = store.save(nextState);

            state = saved.state;

            persistenceWarning = saved.persisted
                ? ""
                : " Browser storage is unavailable; changes may be lost after reload.";

            renderDailyPlan(result);

            feedback(
                "Your daily plan is ready." + persistenceWarning
            );

        } catch (error) {
            byId("daily-results").hidden = true;
            feedback(error.message, true);
        }
    }

    function resetPreferences() {
        if (!basePlan) return;

        const confirmed = window.confirm(
            "Reset your available time, energy preference and all saved task estimates?"
        );

        if (!confirmed) return;

        const result = store.reset();

        state = result.state;

        persistenceWarning = result.persisted
            ? ""
            : " Browser storage is unavailable; reset may not survive reload.";

        syncControls();
        renderEstimates();

        renderDailyPlan(
            window.NoticeDoneDailyPlanner.buildDailyPlan(
                basePlan,
                state.preferences,
                state.estimates
            )
        );

        feedback(
            "Daily planning preferences reset." +
            persistenceWarning
        );
    }

    function initialize() {
        if (initialized) return;

        if (
            !window.NoticeDoneDailyPlanner ||
            !window.NoticeDoneDailyStorage
        ) {
            throw new Error("Daily planning modules unavailable.");
        }

        store = window.NoticeDoneDailyStorage.createStore();
        state = store.load();

        syncControls();

        byId("daily-form").addEventListener(
            "submit",
            buildPlan
        );

        byId("daily-form").addEventListener(
            "input",
            event => {
                if (event.target.id === "daily-minutes") {
                    syncPresets();
                }

                if (event.target.name === "daily-energy") {
                    setText(
                        "daily-energy-guidance",
                        guidance[event.target.value]
                    );
                }

                markDirty();
            }
        );

        document.querySelectorAll(
            "#daily-planner [data-minutes]"
        ).forEach(button => {
            button.addEventListener("click", () => {
                byId("daily-minutes").value =
                    button.dataset.minutes;

                syncPresets();
                markDirty();
            });
        });

        byId("daily-reset").addEventListener(
            "click",
            resetPreferences
        );

        initialized = true;
    }

    function update(plan) {
        initialize();

        basePlan = plan;

        syncControls();
        renderEstimates();
        setControlsEnabled(true);

        const result =
            window.NoticeDoneDailyPlanner.buildDailyPlan(
                basePlan,
                state.preferences,
                state.estimates
            );

        renderDailyPlan(result);

        feedback(
            "Daily plan updated from your accepted obligations." +
            persistenceWarning
        );
    }

    function clear(message = "Daily plan unavailable. Refresh your action plan.") {
        basePlan = null;

        byId("daily-results").hidden = true;

        byId("daily-estimates").replaceChildren(
            element("p", "planner-empty", message)
        );

        setControlsEnabled(false);
        feedback(message);
    }

    window.NoticeDoneDailyUI = Object.freeze({
        update,
        clear
    });

})();

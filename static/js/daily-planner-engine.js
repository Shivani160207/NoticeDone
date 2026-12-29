(function (root) {
    "use strict";

    const allowedEnergy = [
        "gentle",
        "balanced",
        "focused"
    ];

    const urgentStatuses = new Set([
        "overdue",
        "due_today",
        "due_soon"
    ]);

    function validateMinutes(value, max) {
        if (
            typeof value !== "number" &&
            typeof value !== "string"
        ) {
            return null;
        }

        if (String(value).trim() === "") {
            return null;
        }

        const number = Number(value);

        return Number.isInteger(number) &&
            number > 0 &&
            number <= max
            ? number
            : null;
    }

    function normalizePreferences(preferences = {}) {
        if (!preferences || typeof preferences !== "object") {
            throw new TypeError("Invalid planning preferences.");
        }

        const availableMinutes = validateMinutes(
            preferences.availableMinutes ?? 60,
            1440
        );

        if (availableMinutes === null) {
            throw new RangeError(
                "Available time must be between 1 and 1440 minutes."
            );
        }

        const energy = preferences.energy ?? "balanced";

        if (!allowedEnergy.includes(energy)) {
            throw new RangeError("Invalid energy preference.");
        }

        return {
            availableMinutes,
            energy
        };
    }

    function getEnergyGuidance(energy) {
        const guidance = {
            gentle:
                "Take manageable steps and allow yourself breaks.",
            balanced:
                "Maintain a realistic and manageable workload.",
            focused:
                "Use your available time for important obligations."
        };

        return guidance[energy];
    }

    function buildDailyPlan(
        plan,
        preferences = {},
        estimates = {}
    ) {
        if (
            !plan ||
            !Array.isArray(plan.ready) ||
            !Array.isArray(plan.blocked)
        ) {
            throw new TypeError(
                "A valid dependency-aware plan is required."
            );
        }

        if (
            !estimates ||
            typeof estimates !== "object" ||
            Array.isArray(estimates)
        ) {
            throw new TypeError("Invalid task estimates.");
        }

        const settings = normalizePreferences(preferences);

        let remainingMinutes = settings.availableMinutes;
        let allocationPaused = false;

        const focusToday = [];
        const later = [];
        const needsEstimate = [];
        const urgentAttention = [];

        const blocked = plan.blocked.map(task => ({
            ...task,
            daily_status: "blocked"
        }));

        function flagUrgent(task, reason) {
            const directlyUrgent =
                urgentStatuses.has(task.urgency);

            const inheritedUrgency =
                urgentStatuses.has(task.planning_urgency);

            if (directlyUrgent || inheritedUrgency) {
                urgentAttention.push({
                    ...task,
                    attention_reason: directlyUrgent
                        ? reason
                        : "This prerequisite supports an urgent obligation. " +
                          (task.estimated_minutes === null
                              ? "Add a time estimate."
                              : "Review its place in your daily plan.")
                });
            }
        }

        for (const task of plan.ready) {
            const id = task.obligation_id;

            const estimate = Object.prototype.hasOwnProperty.call(
                estimates,
                id
            )
                ? validateMinutes(estimates[id], 1440)
                : null;

            if (estimate === null) {
                const entry = {
                    ...task,
                    estimated_minutes: null,
                    daily_status: "needs_estimate",
                    daily_reason:
                        "Enter an estimated duration before allocating time."
                };

                needsEstimate.push(entry);

                flagUrgent(
                    entry,
                    "An urgent obligation needs a time estimate."
                );

                allocationPaused = true;
                continue;
            }

            if (allocationPaused || estimate > remainingMinutes) {
                const reason = allocationPaused
                    ? "A higher-ranked obligation needs attention first."
                    : "This obligation exceeds the remaining time.";

                const entry = {
                    ...task,
                    estimated_minutes: estimate,
                    daily_status: "later",
                    daily_reason: reason
                };

                later.push(entry);

                flagUrgent(
                    entry,
                    "An urgent obligation is outside today's allocated plan."
                );

                allocationPaused = true;
                continue;
            }

            focusToday.push({
                ...task,
                estimated_minutes: estimate,
                daily_status: "focus_today",
                daily_reason:
                    "Ready to act and fits within your available time."
            });

            remainingMinutes -= estimate;
        }

        for (const task of blocked) {
            flagUrgent(
                task,
                "An urgent obligation has an unfinished or unavailable prerequisite."
            );
        }

        return {
            preferences: settings,
            energyGuidance: getEnergyGuidance(settings.energy),

            focusToday,
            later,
            needsEstimate,
            blocked,
            urgentAttention,

            summary: {
                availableMinutes: settings.availableMinutes,
                allocatedMinutes:
                    settings.availableMinutes - remainingMinutes,
                remainingMinutes,
                focusCount: focusToday.length,
                laterCount: later.length,
                estimateCount: needsEstimate.length,
                blockedCount: blocked.length,
                urgentAttentionCount: urgentAttention.length
            }
        };
    }

    const engine = Object.freeze({
        buildDailyPlan,
        normalizePreferences,
        validateMinutes
    });

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = engine;
    } else {
        root.NoticeDoneDailyPlanner = engine;
    }

})(
    typeof globalThis !== "undefined"
        ? globalThis
        : this
);

(function (root) {
    "use strict";

    const urgencyRank = {
        overdue: 5,
        due_today: 4,
        due_soon: 3,
        upcoming: 2,
        no_deadline: 1
    };

    const priorityRank = {
        high: 3,
        medium: 2,
        low: 1
    };

    const normalize = value =>
        String(value ?? "")
            .normalize("NFKC")
            .trim()
            .replace(/\s+/g, " ")
            .toLowerCase();

    function resolveDependency(task, dependency, accepted, byId) {
        if (typeof dependency !== "string" || !dependency.trim()) {
            return {
                state: "invalid",
                prerequisite: null
            };
        }

        const matches = byId.has(dependency)
            ? [byId.get(dependency)]
            : accepted.filter(candidate =>
                candidate.document_id === task.document_id &&
                normalize(candidate.title) === normalize(dependency)
            );

        if (matches.length !== 1) {
            return {
                state: matches.length ? "ambiguous" : "missing",
                prerequisite: null
            };
        }

        return {
            state: "resolved",
            prerequisite: matches[0]
        };
    }

    function planningDays(task) {
        const days = task.planning_days_remaining ??
            task.days_remaining;

        return Number.isFinite(days) ? days : Infinity;
    }

    function compareTasks(a, b) {
        return (
            (urgencyRank[b.planning_urgency || b.urgency] || 0) -
            (urgencyRank[a.planning_urgency || a.urgency] || 0) ||

            (priorityRank[b.planning_priority || b.effective_priority || b.priority] || 0) -
            (priorityRank[a.planning_priority || a.effective_priority || a.priority] || 0) ||

            planningDays(a) - planningDays(b) ||

            Number(b.status === "in_progress") -
            Number(a.status === "in_progress") ||

            String(a.obligation_id).localeCompare(
                String(b.obligation_id)
            )
        );
    }

    function explain(task) {
        const reasons = [];

        const urgencyReasons = {
            overdue: "The deadline has already passed.",
            due_today: "This obligation is due today.",
            due_soon: "The deadline is approaching.",
            upcoming: "This obligation has an upcoming deadline.",
            no_deadline: "No specific deadline is recorded."
        };

        reasons.push(
            urgencyReasons[task.urgency] ||
            "Deadline urgency is unavailable."
        );

        const priority =
            task.effective_priority || task.priority;

        if (priority === "high") {
            reasons.push("This is a high-priority obligation.");
        }

        if (task.status === "in_progress") {
            reasons.push("Work has already started.");
        }

        for (const dependent of task.priority_inherited_from || []) {
            reasons.push(
                `Prioritized because it supports completion of: ${dependent.title}.`
            );
        }

        return reasons;
    }

    function buildPlan(records) {
        if (!Array.isArray(records)) {
            throw new TypeError("Obligations must be an array.");
        }

        const accepted = records.filter(task =>
            task && task.review_status === "accepted"
        );

        const seenIds = new Set();
        const validStatuses = new Set([
            "pending",
            "in_progress",
            "completed",
            "cancelled"
        ]);

        for (const task of accepted) {
            const id = task.obligation_id;

            if (typeof id !== "string" || !id.trim()) {
                throw new TypeError(
                    "Accepted obligation has an invalid ID."
                );
            }

            if (seenIds.has(id)) {
                throw new TypeError(
                    "Duplicate obligation ID detected."
                );
            }

            seenIds.add(id);

            if (!validStatuses.has(task.status)) {
                throw new TypeError(
                    "Accepted obligation has an unsupported status."
                );
            }
        }

        const byId = new Map(
            accepted.map(task => [task.obligation_id, task])
        );

        const active = accepted.filter(task =>
            ["pending", "in_progress"].includes(task.status)
        );

        const edges = new Map();
        const issues = new Map();

        function addIssue(id, message) {
            if (!issues.has(id)) issues.set(id, []);
            issues.get(id).push(message);
        }

        for (const task of active) {
            const id = task.obligation_id;
            const resolved = [];

            if (!Array.isArray(task.dependencies)) {
                addIssue(id, "Invalid dependency list.");
                edges.set(id, []);
                continue;
            }

            const dependencies = task.dependencies;

            for (const dependency of dependencies) {
                const resolution = resolveDependency(
                    task, dependency, accepted, byId
                );

                if (resolution.state === "invalid") {
                    addIssue(id, "Invalid dependency reference.");
                    continue;
                }

                if (resolution.state !== "resolved") {
                    addIssue(
                        id,
                        resolution.state === "ambiguous"
                            ? `Ambiguous prerequisite: ${dependency}`
                            : `Unresolved prerequisite: ${dependency}`
                    );
                    continue;
                }

                const prerequisite = resolution.prerequisite;

                if (prerequisite.status === "completed") {
                    continue;
                }

                if (!["pending", "in_progress"].includes(
                    prerequisite.status
                )) {
                    addIssue(
                        id,
                        `Unavailable prerequisite: ${prerequisite.title}`
                    );
                    continue;
                }

                resolved.push(prerequisite.obligation_id);
            }

            edges.set(id, [...new Set(resolved)]);
        }

        // Detect circular dependencies.
        const visiting = new Set();
        const visited = new Set();
        const stack = [];

        function visit(id) {
            if (visiting.has(id)) {
                const start = stack.indexOf(id);

                for (const member of stack.slice(start)) {
                    addIssue(member, "Circular dependency detected.");
                }

                return;
            }

            if (visited.has(id)) return;

            visiting.add(id);
            stack.push(id);

            for (const dependency of edges.get(id) || []) {
                visit(dependency);
            }

            stack.pop();
            visiting.delete(id);
            visited.add(id);
        }

        active.forEach(task => visit(task.obligation_id));

        // Inherit ranking only through resolvable dependency chains.
        const planningTasks = new Map(
            active.map(task => [
                task.obligation_id,
                {
                    ...task,
                    planning_urgency: task.urgency,
                    planning_priority:
                        task.effective_priority || task.priority,
                    planning_days_remaining: task.days_remaining,
                    priority_inherited_from: []
                }
            ])
        );

        const resolvable = new Map();

        function canResolve(id) {
            if (resolvable.has(id)) {
                return resolvable.get(id);
            }

            if (issues.has(id)) {
                resolvable.set(id, false);
                return false;
            }

            // Also protects against recursive cycles.
            resolvable.set(id, false);

            const result = (edges.get(id) || [])
                .every(dependency => canResolve(dependency));

            resolvable.set(id, result);
            return result;
        }

        for (const dependent of active) {
            if (!canResolve(dependent.obligation_id)) {
                continue;
            }

            const seen = new Set();

            function inherit(id) {
                if (seen.has(id)) return;
                seen.add(id);

                const task = planningTasks.get(id);
                if (!task) return;

                let promoted = false;

                if (
                    (urgencyRank[dependent.urgency] || 0) >
                    (urgencyRank[task.planning_urgency] || 0)
                ) {
                    task.planning_urgency = dependent.urgency;
                    promoted = true;
                }

                const priority =
                    dependent.effective_priority || dependent.priority;

                if (
                    (priorityRank[priority] || 0) >
                    (priorityRank[task.planning_priority] || 0)
                ) {
                    task.planning_priority = priority;
                    promoted = true;
                }

                if (
                    Number.isFinite(dependent.days_remaining) &&
                    dependent.days_remaining < planningDays(task)
                ) {
                    task.planning_days_remaining =
                        dependent.days_remaining;
                    promoted = true;
                }

                if (promoted) {
                    task.priority_inherited_from.push({
                        obligation_id: dependent.obligation_id,
                        title: dependent.title,
                        urgency: dependent.urgency
                    });
                }

                for (const prerequisite of edges.get(id) || []) {
                    inherit(prerequisite);
                }
            }

            for (
                const prerequisite of
                edges.get(dependent.obligation_id) || []
            ) {
                inherit(prerequisite);
            }
        }

        const rankedActive = active.map(
            task => planningTasks.get(task.obligation_id)
        );

        const ready = [];
        const blocked = [];

        for (const task of rankedActive) {
            const id = task.obligation_id;
            const prerequisites = edges.get(id) || [];

            const reasons = [
                ...new Set(issues.get(id) || []),
                ...prerequisites.map(dependency =>
                    `Waiting for: ${byId.get(dependency).title}`
                )
            ];

            const entry = {
                ...task,
                prerequisite_ids: prerequisites,
                reasons: reasons.length ? reasons : explain(task)
            };

            if (reasons.length) {
                blocked.push(entry);
            } else {
                ready.push(entry);
            }
        }

        ready.sort(compareTasks);
        blocked.sort(compareTasks);

        // Build a proposed sequence without changing task status.
        const remaining = new Map(
            rankedActive.map(task => [task.obligation_id, task])
        );

        const scheduled = new Set();
        const sequence = [];

        while (remaining.size) {
            const candidates = [...remaining.values()]
                .filter(task =>
                    !issues.has(task.obligation_id) &&
                    (edges.get(task.obligation_id) || [])
                        .every(id => scheduled.has(id))
                )
                .sort(compareTasks);

            if (!candidates.length) break;

            const next = candidates[0];

            sequence.push({
                ...next,
                position: sequence.length + 1,
                reasons: explain(next),
                prerequisite_ids:
                    edges.get(next.obligation_id) || []
            });

            scheduled.add(next.obligation_id);
            remaining.delete(next.obligation_id);
        }

        return {
            recommended: ready[0] || null,
            ready,
            blocked,
            sequence,
            unscheduled: [...remaining.values()],
            summary: {
                accepted: accepted.length,
                active: active.length,
                ready: ready.length,
                blocked: blocked.length,
                completed: accepted.filter(
                    task => task.status === "completed"
                ).length,
                cancelled: accepted.filter(
                    task => task.status === "cancelled"
                ).length
            }
        };
    }

    const engine = Object.freeze({
        buildPlan,
        compareTasks,
        resolveDependency
    });

    if (typeof module !== "undefined" && module.exports) {
        module.exports = engine;
    } else {
        root.NoticeDonePlanner = engine;
    }

})(typeof globalThis !== "undefined" ? globalThis : this);

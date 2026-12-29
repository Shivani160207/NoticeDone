(function (root) {
    "use strict";

    const planner =
        typeof module !== "undefined" && module.exports
            ? require("./planner-engine.js")
            : root.NoticeDonePlanner;

    const documentNodeId = id => `document:${id}`;
    const obligationNodeId = id => `obligation:${id}`;

    function buildGraph(documents, records) {
        if (!Array.isArray(documents)) {
            throw new TypeError("Documents must be an array.");
        }

        if (!Array.isArray(records)) {
            throw new TypeError("Obligations must be an array.");
        }

        if (!planner || !planner.resolveDependency) {
            throw new Error("Shared planning engine unavailable.");
        }

        // Reuse existing validation and planning intelligence.
        const plan = planner.buildPlan(records);

        const accepted = records.filter(task =>
            task && task.review_status === "accepted"
        );

        const byId = new Map(
            accepted.map(task => [task.obligation_id, task])
        );

        const planningEntries = new Map(
            [...plan.ready, ...plan.blocked].map(task => [
                task.obligation_id, task
            ])
        );

        const blockedIds = new Set(
            plan.blocked.map(task => task.obligation_id)
        );

        const unscheduledIds = new Set(
            plan.unscheduled.map(task => task.obligation_id)
        );

        const nodes = [];
        const edges = [];
        const nodeIds = new Set();
        const edgeIds = new Set();

        function addNode(node) {
            if (nodeIds.has(node.id)) return;

            nodeIds.add(node.id);
            nodes.push(node);
        }

        function addEdge(source, target, type, state) {
            const id = JSON.stringify([
                source, target, type, state
            ]);

            if (edgeIds.has(id)) return;

            edgeIds.add(id);

            edges.push({
                id,
                source,
                target,
                type,
                state
            });
        }

        // Preserve document history, including documents
        // without accepted obligations.
        for (const document of documents) {
            if (
                !document ||
                typeof document.document_id !== "string" ||
                !document.document_id.trim()
            ) {
                throw new TypeError("Invalid document ID.");
            }

            const id = documentNodeId(document.document_id);

            if (nodeIds.has(id)) {
                throw new TypeError("Duplicate document ID.");
            }

            addNode({
                id,
                type: "document",
                record_id: document.document_id,
                label:
                    document.title ||
                    document.filename ||
                    document.original_filename ||
                    "Untitled document",
                missing: false
            });
        }

        // Include completed and cancelled accepted obligations.
        for (const task of accepted) {
            const id = obligationNodeId(task.obligation_id);

            const entry = planningEntries.get(
                task.obligation_id
            );

            addNode({
                id,
                type: "obligation",
                record_id: task.obligation_id,
                document_id: task.document_id,
                label: task.title || "Untitled obligation",
                status: task.status,
                urgency: task.urgency,
                priority:
                    task.effective_priority || task.priority,
                planning_urgency:
                    entry?.planning_urgency || task.urgency,
                planning_priority:
                    entry?.planning_priority ||
                    task.effective_priority ||
                    task.priority,
                deadline: task.deadline ?? null,
                blocked: blockedIds.has(task.obligation_id),
                unscheduled:
                    unscheduledIds.has(task.obligation_id),
                recommended:
                    plan.recommended?.obligation_id ===
                    task.obligation_id,
                reasons: [...(entry?.reasons || [])]
            });

            if (
                typeof task.document_id === "string" &&
                task.document_id.trim()
            ) {
                const sourceId = documentNodeId(
                    task.document_id
                );

                if (!nodeIds.has(sourceId)) {
                    addNode({
                        id: sourceId,
                        type: "document",
                        record_id: task.document_id,
                        label: "Source document unavailable",
                        missing: true
                    });
                }

                addEdge(
                    sourceId,
                    id,
                    "source",
                    "linked"
                );
            }
        }

        function addUnresolved(task, reference, state, index) {
            const id = "unresolved:" + JSON.stringify([
                task.obligation_id,
                index
            ]);

            addNode({
                id,
                type: "unresolved",
                label:
                    typeof reference === "string" &&
                    reference.trim()
                        ? reference
                        : "Invalid dependency",
                state,
                dependent_id: task.obligation_id
            });

            addEdge(
                id,
                obligationNodeId(task.obligation_id),
                "dependency",
                state
            );
        }

        // Preserve all recorded dependency relationships,
        // even when prerequisites have been completed.
        for (const task of accepted) {
            if (!Array.isArray(task.dependencies)) {
                addUnresolved(
                    task, null, "invalid", -1
                );

                continue;
            }

            task.dependencies.forEach((dependency, index) => {
                const result = planner.resolveDependency(
                    task,
                    dependency,
                    accepted,
                    byId
                );

                if (result.state !== "resolved") {
                    addUnresolved(
                        task,
                        dependency,
                        result.state,
                        index
                    );

                    return;
                }

                const prerequisite = result.prerequisite;

                const state =
                    prerequisite.status === "completed"
                        ? "satisfied"
                        : prerequisite.status === "cancelled"
                            ? "unavailable"
                            : "pending";

                addEdge(
                    obligationNodeId(
                        prerequisite.obligation_id
                    ),
                    obligationNodeId(task.obligation_id),
                    "dependency",
                    state
                );
            });
        }

        const dependencyEdges = edges.filter(
            edge => edge.type === "dependency"
        );

        return {
            nodes,
            edges,
            summary: {
                documents: nodes.filter(
                    node =>
                        node.type === "document" &&
                        !node.missing
                ).length,
                missing_documents: nodes.filter(
                    node =>
                        node.type === "document" &&
                        node.missing
                ).length,
                obligations: accepted.length,
                active: plan.summary.active,
                blocked: plan.summary.blocked,
                completed: plan.summary.completed,
                cancelled: plan.summary.cancelled,
                dependencies: dependencyEdges.length,
                unresolved: nodes.filter(
                    node => node.type === "unresolved"
                ).length,
                satisfied: dependencyEdges.filter(
                    edge => edge.state === "satisfied"
                ).length,
                unavailable: dependencyEdges.filter(
                    edge => edge.state === "unavailable"
                ).length
            }
        };
    }

    const engine = Object.freeze({
        buildGraph
    });

    if (typeof module !== "undefined" && module.exports) {
        module.exports = engine;
    } else {
        root.NoticeDoneGraph = engine;
    }

})(typeof globalThis !== "undefined" ? globalThis : this);

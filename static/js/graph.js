(function () {
    "use strict";

    const api = window.NoticeDoneAPI;

    const elements = {
        feedback: document.getElementById("graph-feedback"),
        svg: document.getElementById("graph-svg"),
        viewport: document.getElementById("graph-viewport"),
        empty: document.getElementById("graph-empty"),
        refresh: document.getElementById("graph-refresh"),
        relationships: document.getElementById(
            "graph-relationship-list"
        )
    };

    let navigation = null;

    let loading = false;
    let currentGraph = null;
    let rawDocuments = new Map();
    let rawObligations = new Map();
    let selectedId = null;
    let activeFilter = "all";

    const details = document.getElementById("graph-node-details");
    const filters = [...document.querySelectorAll(".graph-filters button")];

    function addDetail(parent, label, value) {
        if (value === null || value === undefined || value === "") return;
        const section = document.createElement("section");
        section.className = "graph-detail-field";
        const heading = document.createElement("h4");
        heading.textContent = label;
        const content = document.createElement("p");
        content.textContent = typeof value === "object"
            ? JSON.stringify(value, null, 2)
            : String(value);
        section.append(heading, content);
        parent.appendChild(section);
    }

    function resetDetails() {
        selectedId = null;
        const message = document.createElement("p");
        message.textContent = "Select a node to explore its evidence and relationships.";
        details.replaceChildren(message);
    }

    function selectNode(id) {
        if (!currentGraph) return;
        const node = currentGraph.nodes.find(n => n.id === id);
        if (!node) return;

        selectedId = id;
        details.replaceChildren();

        const title = document.createElement("h3");
        title.className = "graph-selected-title";
        title.textContent = node.label;
        details.appendChild(title);

        addDetail(details, "Node type", node.type);

        if (node.type === "obligation") {
            const task = rawObligations.get(node.record_id) || {};
            const source = rawDocuments.get(node.document_id);

            addDetail(details, "Status", node.status);
            addDetail(details, "Deadline",
                task.deadline || task.deadline_text || "No deadline specified");
            addDetail(details, "Urgency", node.urgency);
            addDetail(details, "Original priority", task.priority);
            addDetail(details, "Effective priority", node.priority);
            addDetail(details, "Description", task.description);
            addDetail(details, "Source document",
                source?.title || "Source unavailable");
            addDetail(details, "Supporting evidence",
                task.source_evidence || "Evidence unavailable");
            addDetail(details, "Required actions", task.required_actions);
            addDetail(details, "Confidence", task.confidence);

            if (node.reasons?.length) {
                addDetail(details, "Planning explanation",
                    node.reasons.join("\n"));
            }
        } else if (node.type === "document") {
            const source = rawDocuments.get(node.record_id);
            addDetail(details, "Filename", source?.filename);
            addDetail(details, "Document type", source?.document_type);
            addDetail(details, "Accepted obligations",
                currentGraph.edges.filter(e =>
                    e.source === id && e.type === "source").length);
            if (node.missing) {
                addDetail(details, "Availability", "Source record unavailable");
            }
        } else {
            addDetail(details, "Dependency state", node.state);
            addDetail(details, "Explanation",
                "This prerequisite could not be resolved reliably. Review the original notice.");
        }

        const connections = currentGraph.edges.filter(e =>
            e.source === id || e.target === id);

        connections.forEach(edge => {
            const otherId = edge.source === id ? edge.target : edge.source;
            const other = currentGraph.nodes.find(n => n.id === otherId);
            if (!other) return;

            const label = edge.type === "source"
                ? (edge.source === id ? "Contains" : "Source")
                : (edge.target === id ? "Prerequisite" : "Required before");

            addDetail(details, label,
                other.label + (edge.type === "dependency"
                    ? " (" + edge.state + ")" : ""));
        });

        applyHighlight();
    }

    function applyHighlight() {
        const connected = new Set([selectedId]);

        if (currentGraph && selectedId) {
            currentGraph.edges.forEach(edge => {
                if (edge.source === selectedId) connected.add(edge.target);
                if (edge.target === selectedId) connected.add(edge.source);
            });
        }

        elements.viewport.querySelectorAll(".graph-node").forEach(el => {
            const id = el.dataset.nodeId;
            el.classList.toggle("is-selected", id === selectedId);
            el.classList.toggle("is-dimmed",
                Boolean(selectedId) && !connected.has(id));
            el.setAttribute("aria-pressed", String(id === selectedId));
        });

        elements.viewport.querySelectorAll(".graph-edge").forEach(el => {
            const related = el.dataset.source === selectedId ||
                el.dataset.target === selectedId;
            el.classList.toggle("is-dimmed", Boolean(selectedId) && !related);
            el.classList.toggle("is-highlighted", Boolean(selectedId) && related);
        });
    }

    function filteredGraph() {
        if (activeFilter === "all") return currentGraph;

        const ids = new Set(currentGraph.nodes.filter(node => {
            if (node.type !== "obligation") return false;
            if (activeFilter === "blocked") return node.blocked;
            if (activeFilter === "completed") return node.status === "completed";
            return ["pending", "in_progress"].includes(node.status) &&
                ["overdue", "due_today", "due_soon"].includes(
                    node.planning_urgency || node.urgency);
        }).map(node => node.id));

        const matches = new Set(ids);
        currentGraph.edges.forEach(edge => {
            if (matches.has(edge.target)) ids.add(edge.source);
            if (edge.type === "dependency" && matches.has(edge.source)) {
                ids.add(edge.target);
            }
        });

        return {
            ...currentGraph,
            nodes: currentGraph.nodes.filter(n => ids.has(n.id)),
            edges: currentGraph.edges.filter(e =>
                ids.has(e.source) && ids.has(e.target))
        };
    }

    function renderFiltered() {
        if (!currentGraph) return;
        if (navigation) {
            navigation.destroy();
            navigation = null;
        }

        resetDetails();
        const graph = filteredGraph();
        renderRelationships(graph);
        elements.viewport.replaceChildren();

        if (!graph.nodes.length) {
            elements.svg.setAttribute("hidden", "");
            setEmpty("No matching obligations.",
                "Choose another filter to explore your network.");
            return;
        }

        const layout = window.NoticeDoneGraphRenderer.render(
            elements.svg, elements.viewport, graph);

        elements.empty.hidden = true;
        elements.svg.removeAttribute("hidden");

        navigation = window.NoticeDoneGraphNavigation.attach(
            elements.svg, elements.viewport, layout);

        elements.viewport.querySelectorAll(".graph-node").forEach(el => {
            el.addEventListener("click", () => selectNode(el.dataset.nodeId));
            el.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectNode(el.dataset.nodeId);
                }
            });
        });
    }

    filters.forEach(button => {
        button.addEventListener("click", () => {
            activeFilter = button.dataset.filter;
            filters.forEach(item => item.setAttribute(
                "aria-pressed", String(item === button)));
            renderFiltered();
        });
    });


    const counters = {
        documents: "graph-documents",
        obligations: "graph-obligations",
        dependencies: "graph-dependencies",
        blocked: "graph-blocked"
    };

    function setCounters(summary = null) {
        Object.entries(counters).forEach(([key, id]) => {
            document.getElementById(id).textContent =
                summary ? summary[key] : "—";
        });
    }

    function setFeedback(message, state = "normal") {
        elements.feedback.textContent = message;
        elements.feedback.dataset.state = state;
    }

    function setEmpty(title, description) {
        elements.empty.querySelector("h3").textContent = title;
        elements.empty.querySelector("p").textContent = description;
        elements.empty.hidden = false;
    }

    function setRelationshipMessage(message) {
        const paragraph = document.createElement("p");
        paragraph.className = "graph-muted";
        paragraph.textContent = message;

        elements.relationships.replaceChildren(paragraph);
    }


    function clearGraph() {
        currentGraph = null;
        rawDocuments.clear();
        rawObligations.clear();
        resetDetails();
        activeFilter = "all";
        filters.forEach(button => {
            button.disabled = true;
            button.setAttribute("aria-pressed",
                String(button.dataset.filter === "all"));
        });

        if (navigation) {
            navigation.destroy();
            navigation = null;
        }

        elements.svg.setAttribute("hidden", "");
        elements.viewport.replaceChildren();

        document.getElementById(
            "graph-zoom-level"
        ).textContent = "100%";

        [
            "graph-zoom-in",
            "graph-zoom-out",
            "graph-fit",
            "graph-reset"
        ].forEach(id => {
            document.getElementById(id).disabled = true;
        });
    }

    function renderRelationships(graph) {
        if (!graph.edges.length) {
            setRelationshipMessage(
                "No obligation relationships are available yet."
            );
            return;
        }

        const nodes = new Map(
            graph.nodes.map(node => [node.id, node])
        );

        const list = document.createElement("ul");
        list.className = "graph-readable-list";

        graph.edges.forEach(edge => {
            const source = nodes.get(edge.source);
            const target = nodes.get(edge.target);

            if (!source || !target) return;

            const item = document.createElement("li");

            const relationship = edge.type === "source"
                ? "contains"
                : source.type === "unresolved"
                    ? "is an unresolved prerequisite for"
                    : "is required before";

            item.textContent =
                `${source.label} ${relationship} ${target.label}`;

            if (edge.type === "dependency") {
                item.textContent += ` (${edge.state})`;
            }

            list.appendChild(item);
        });

        elements.relationships.replaceChildren(list);
    }

    function normalizeDocuments(documents) {
        if (!Array.isArray(documents)) {
            throw new Error("Invalid document history response.");
        }

        return documents.map(document => ({
            ...document,
            title:
                document.document_title ||
                document.title ||
                document.filename ||
                "Untitled document"
        }));
    }

    async function loadGraph() {
        if (loading) return;

        loading = true;
        elements.refresh.disabled = true;

        try {
            clearGraph();
            setCounters();

            setFeedback(
                "Loading your saved documents and obligations...",
                "loading"
            );

            setEmpty(
                "Preparing your network.",
                "Loading your saved obligation relationships."
            );

            setRelationshipMessage("Loading relationships...");

            const [documents, obligations] = await Promise.all([
                api.getDocumentHistory(),
                api.getAcceptedObligations()
            ]);

            const graph = window.NoticeDoneGraph.buildGraph(
                normalizeDocuments(documents),
                obligations
            );


            currentGraph = graph;
            rawDocuments = new Map(normalizeDocuments(documents)
                .map(doc => [doc.document_id, doc]));
            rawObligations = new Map(obligations
                .map(task => [task.obligation_id, task]));

            filters.forEach(button => button.disabled = false);
            setCounters(graph.summary);

            renderRelationships(graph);

            if (!graph.nodes.length) {
                setEmpty(
                    "Your network is empty.",
                    "Upload a document and accept its obligations to begin."
                );

                setFeedback(
                    "No saved documents or accepted obligations found.",
                    "normal"
                );

                return;
            }

            renderFiltered();

            const documentCount = graph.summary.documents;
            const obligationCount = graph.summary.obligations;

            let message =
                `Live network: ${documentCount} saved ` +
                `document${documentCount === 1 ? "" : "s"} · ` +
                `${obligationCount} accepted ` +
                `obligation${obligationCount === 1 ? "" : "s"}.`;

            if (graph.summary.unresolved > 0) {
                message +=
                    ` ${graph.summary.unresolved} unresolved ` +
                    "dependency references require attention.";
            }

            if (graph.summary.missing_documents > 0) {
                message +=
                    ` ${graph.summary.missing_documents} source ` +
                    "document records are unavailable.";
            }

            setFeedback(message, "normal");

            console.info(
                "NoticeDone live graph:",
                graph.summary
            );

        } catch (error) {
            console.error("Live graph failed:", error);

            clearGraph();
            setCounters();

            setEmpty(
                "Your network is unavailable.",
                "Refresh to try loading your saved relationships again."
            );

            setRelationshipMessage(
                "Relationships could not be loaded."
            );

            setFeedback(
                "Unable to load your obligation network. " +
                "Please refresh and try again.",
                "error"
            );

        } finally {
            loading = false;
            elements.refresh.disabled = false;
        }
    }

    elements.refresh.addEventListener("click", loadGraph);

    loadGraph();

})();

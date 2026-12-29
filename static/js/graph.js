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

            const layout = window.NoticeDoneGraphRenderer.render(
                elements.svg,
                elements.viewport,
                graph
            );

            elements.empty.hidden = true;
            elements.svg.removeAttribute("hidden");

            navigation = window.NoticeDoneGraphNavigation.attach(
                elements.svg,
                elements.viewport,
                layout
            );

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

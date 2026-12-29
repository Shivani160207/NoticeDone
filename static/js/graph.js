(function () {
    "use strict";

    const documents = [
        {
            document_id: "preview-notice",
            title: "Internship Notice"
        }
    ];

    const defaults = {
        document_id: "preview-notice",
        review_status: "accepted",
        status: "pending",
        priority: "medium",
        effective_priority: "medium",
        urgency: "upcoming",
        days_remaining: 5,
        dependencies: []
    };

    const obligations = [
        {
            ...defaults,
            obligation_id: "preview-registration",
            title: "Submit internship registration",
            priority: "high",
            effective_priority: "high",
            urgency: "due_today",
            days_remaining: 0
        },
        {
            ...defaults,
            obligation_id: "preview-resume",
            title: "Upload updated resume"
        },
        {
            ...defaults,
            obligation_id: "preview-orientation",
            title: "Attend internship orientation",
            dependencies: ["preview-registration"]
        }
    ];

    function setCounter(id, value) {
        document.getElementById(id).textContent = value;
    }

    function renderRelationships(graph) {
        const container = document.getElementById(
            "graph-relationship-list"
        );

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
                : "is required before";

            item.textContent =
                `${source.label} ${relationship} ${target.label}`;

            if (edge.type === "dependency") {
                item.textContent += ` (${edge.state})`;
            }

            list.appendChild(item);
        });

        container.replaceChildren(list);
    }

    function initialize() {
        const feedback = document.getElementById("graph-feedback");
        const svg = document.getElementById("graph-svg");
        const viewport = document.getElementById("graph-viewport");
        const empty = document.getElementById("graph-empty");

        try {
            const graph = window.NoticeDoneGraph.buildGraph(
                documents,
                obligations
            );

            const layout = window.NoticeDoneGraphRenderer.render(
                svg,
                viewport,
                graph
            );

            setCounter("graph-documents", graph.summary.documents);
            setCounter("graph-obligations", graph.summary.obligations);
            setCounter("graph-dependencies", graph.summary.dependencies);
            setCounter("graph-blocked", graph.summary.blocked);

            renderRelationships(graph);

            empty.hidden = true;
            svg.removeAttribute("hidden");

            window.NoticeDoneGraphNavigation.attach(
                svg,
                viewport,
                layout
            );

            feedback.textContent =
                "Development preview — synthetic test data only. " +
                "Your saved documents have not been loaded.";

            console.info("NoticeDone graph preview:", graph.summary);

        } catch (error) {
            console.error("Graph preview failed:", error);

            svg.setAttribute("hidden", "");
            empty.hidden = false;

            feedback.textContent =
                "Graph preview could not be rendered.";

            [
                "graph-documents",
                "graph-obligations",
                "graph-dependencies",
                "graph-blocked"
            ].forEach(id => setCounter(id, "—"));
        }
    }

    initialize();

})();

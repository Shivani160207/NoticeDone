const test = require("node:test");
const assert = require("node:assert/strict");

const { buildGraph } = require(
    "../static/js/graph-engine.js"
);

const document = {
    document_id: "doc-1",
    title: "Test notice"
};

function task(id, changes = {}) {
    return {
        obligation_id: id,
        document_id: "doc-1",
        title: id,
        review_status: "accepted",
        status: "pending",
        priority: "medium",
        effective_priority: "medium",
        urgency: "upcoming",
        days_remaining: 5,
        dependencies: [],
        ...changes
    };
}

function dependencyEdges(graph) {
    return graph.edges.filter(
        edge => edge.type === "dependency"
    );
}

function findTask(graph, id) {
    return graph.nodes.find(
        node => node.id === `obligation:${id}`
    );
}

test("Empty input produces an empty graph", () => {
    const graph = buildGraph([], []);

    assert.equal(graph.nodes.length, 0);
    assert.equal(graph.edges.length, 0);
    assert.equal(graph.summary.obligations, 0);
});

test("Invalid document input is rejected", () => {
    assert.throws(
        () => buildGraph(null, []),
        TypeError
    );
});

test("Invalid obligation input is rejected", () => {
    assert.throws(
        () => buildGraph([], null),
        TypeError
    );
});

test("Documents without obligations are retained", () => {
    const graph = buildGraph([document], []);

    assert.equal(graph.nodes.length, 1);
    assert.equal(graph.summary.documents, 1);
});

test("Accepted obligations become graph nodes", () => {
    const graph = buildGraph(
        [document],
        [task("a"), task("b")]
    );

    assert.equal(graph.summary.obligations, 2);
    assert.equal(graph.nodes.length, 3);
});

test("Pending-review obligations are excluded", () => {
    const graph = buildGraph([document], [
        task("a", { review_status: "pending" })
    ]);

    assert.equal(graph.summary.obligations, 0);
});

test("Rejected obligations are excluded", () => {
    const graph = buildGraph([document], [
        task("a", { review_status: "rejected" })
    ]);

    assert.equal(graph.summary.obligations, 0);
});

test("Source edges point from document to obligation", () => {
    const graph = buildGraph(
        [document], [task("a")]
    );

    assert.equal(graph.edges[0].source, "document:doc-1");
    assert.equal(graph.edges[0].target, "obligation:a");
    assert.equal(graph.edges[0].type, "source");
});

test("Explicit prerequisite IDs resolve correctly", () => {
    const graph = buildGraph([document], [
        task("a"),
        task("b", { dependencies: ["a"] })
    ]);

    const edge = dependencyEdges(graph)[0];

    assert.equal(edge.source, "obligation:a");
    assert.equal(edge.target, "obligation:b");
    assert.equal(edge.state, "pending");
    assert.equal(findTask(graph, "b").blocked, true);
});

test("Normalized prerequisite titles resolve correctly", () => {
    const graph = buildGraph([document], [
        task("a", { title: "Submit Registration" }),
        task("b", {
            dependencies: ["  submit   REGISTRATION  "]
        })
    ]);

    assert.equal(
        dependencyEdges(graph)[0].source,
        "obligation:a"
    );
});

test("Title matching stays within source document", () => {
    const graph = buildGraph([document], [
        task("a", {
            title: "Approval",
            document_id: "doc-2"
        }),
        task("b", { dependencies: ["Approval"] })
    ]);

    assert.equal(
        dependencyEdges(graph)[0].state,
        "missing"
    );
});

test("Explicit IDs can connect different documents", () => {
    const graph = buildGraph([document], [
        task("a", { document_id: "doc-2" }),
        task("b", { dependencies: ["a"] })
    ]);

    assert.equal(
        dependencyEdges(graph)[0].source,
        "obligation:a"
    );
});

test("Completed prerequisites remain visible", () => {
    const graph = buildGraph([document], [
        task("a", { status: "completed" }),
        task("b", { dependencies: ["a"] })
    ]);

    assert.equal(graph.summary.completed, 1);
    assert.equal(graph.summary.satisfied, 1);
    assert.equal(findTask(graph, "b").blocked, false);
    assert.equal(
        dependencyEdges(graph)[0].state,
        "satisfied"
    );
});

test("Cancelled prerequisites remain unavailable", () => {
    const graph = buildGraph([document], [
        task("a", { status: "cancelled" }),
        task("b", { dependencies: ["a"] })
    ]);

    assert.equal(graph.summary.cancelled, 1);
    assert.equal(graph.summary.unavailable, 1);
    assert.equal(findTask(graph, "b").blocked, true);
    assert.equal(
        dependencyEdges(graph)[0].state,
        "unavailable"
    );
});

test("Missing prerequisites produce unresolved nodes", () => {
    const graph = buildGraph([document], [
        task("a", { dependencies: ["Missing approval"] })
    ]);

    assert.equal(graph.summary.unresolved, 1);
    assert.equal(
        dependencyEdges(graph)[0].state,
        "missing"
    );
    assert.equal(findTask(graph, "a").blocked, true);
});

test("Ambiguous prerequisites are not guessed", () => {
    const graph = buildGraph([document], [
        task("a", { title: "Approval" }),
        task("b", { title: "Approval" }),
        task("c", { dependencies: ["Approval"] })
    ]);

    assert.equal(graph.summary.unresolved, 1);
    assert.equal(
        dependencyEdges(graph)[0].state,
        "ambiguous"
    );
});

test("Malformed dependency lists remain visible as invalid", () => {
    const graph = buildGraph([document], [
        task("a", { dependencies: "invalid" })
    ]);

    assert.equal(graph.summary.unresolved, 1);
    assert.equal(
        dependencyEdges(graph)[0].state,
        "invalid"
    );
    assert.equal(findTask(graph, "a").blocked, true);
});

test("Invalid dependency entries are not fabricated", () => {
    const graph = buildGraph([document], [
        task("a", { dependencies: [null, 123, ""] })
    ]);

    assert.equal(graph.summary.unresolved, 3);

    assert.ok(
        dependencyEdges(graph).every(
            edge => edge.state === "invalid"
        )
    );
});

test("Circular relationships remain visible and blocked", () => {
    const graph = buildGraph([document], [
        task("a", { dependencies: ["b"] }),
        task("b", { dependencies: ["a"] })
    ]);

    assert.equal(dependencyEdges(graph).length, 2);
    assert.equal(graph.summary.blocked, 2);
    assert.equal(findTask(graph, "a").unscheduled, true);
    assert.equal(findTask(graph, "b").unscheduled, true);
});

test("Self-dependencies remain visible and blocked", () => {
    const graph = buildGraph([document], [
        task("a", { dependencies: ["a"] })
    ]);

    const edge = dependencyEdges(graph)[0];

    assert.equal(edge.source, edge.target);
    assert.equal(findTask(graph, "a").blocked, true);
});

test("Repeated resolved dependencies do not duplicate edges", () => {
    const graph = buildGraph([document], [
        task("a"),
        task("b", { dependencies: ["a", "a", "a"] })
    ]);

    assert.equal(dependencyEdges(graph).length, 1);
});

test("Missing source documents receive a placeholder", () => {
    const graph = buildGraph([], [task("a")]);

    assert.equal(graph.summary.documents, 0);
    assert.equal(graph.summary.missing_documents, 1);

    const source = graph.nodes.find(
        node => node.type === "document"
    );

    assert.equal(source.missing, true);
});

test("Duplicate document IDs are rejected", () => {
    assert.throws(
        () => buildGraph([document, document], []),
        /Duplicate document ID/
    );
});

test("Invalid document IDs are rejected", () => {
    assert.throws(
        () => buildGraph([{ document_id: "" }], []),
        /Invalid document ID/
    );
});

test("Duplicate accepted obligation IDs are rejected", () => {
    assert.throws(
        () => buildGraph([document], [
            task("a"), task("a")
        ]),
        /Duplicate obligation ID/
    );
});

test("Unsupported task statuses are rejected", () => {
    assert.throws(
        () => buildGraph([document], [
            task("a", { status: "unknown" })
        ]),
        /unsupported status/
    );
});

test("Inherited urgency is preserved in graph metadata", () => {
    const graph = buildGraph([document], [
        task("a", {
            urgency: "no_deadline",
            priority: "low",
            effective_priority: "low",
            days_remaining: null
        }),
        task("b", {
            urgency: "due_today",
            priority: "high",
            effective_priority: "high",
            days_remaining: 0,
            dependencies: ["a"]
        })
    ]);

    const prerequisite = findTask(graph, "a");

    assert.equal(prerequisite.urgency, "no_deadline");
    assert.equal(prerequisite.planning_urgency, "due_today");
    assert.equal(prerequisite.planning_priority, "high");
    assert.equal(prerequisite.recommended, true);
});

test("Graph generation does not mutate source records", () => {
    const documents = [document];

    const records = [
        task("a"),
        task("b", { dependencies: ["a"] })
    ];

    const original = JSON.stringify({
        documents, records
    });

    buildGraph(documents, records);

    assert.equal(
        JSON.stringify({ documents, records }),
        original
    );
});

test("All graph edges connect existing unique nodes", () => {
    const graph = buildGraph([document], [
        task("a"),
        task("b", {
            dependencies: ["a", "missing"]
        }),
        task("c", {
            document_id: "missing-document"
        })
    ]);

    const ids = new Set(
        graph.nodes.map(node => node.id)
    );

    assert.equal(ids.size, graph.nodes.length);

    for (const edge of graph.edges) {
        assert.ok(ids.has(edge.source));
        assert.ok(ids.has(edge.target));
    }
});

test("Graph generation is deterministic for identical input", () => {
    const records = [
        task("a"),
        task("b", { dependencies: ["a"] })
    ];

    assert.deepEqual(
        buildGraph([document], records),
        buildGraph([document], records)
    );
});

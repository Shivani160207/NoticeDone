const test = require("node:test");
const assert = require("node:assert/strict");

const {
    buildPlan
} = require("../static/js/planner-engine.js");

function task(id, overrides = {}) {
    return {
        obligation_id: id,
        document_id: "notice-1",
        title: id,
        review_status: "accepted",
        status: "pending",
        priority: "medium",
        urgency: "upcoming",
        days_remaining: 10,
        dependencies: [],
        ...overrides
    };
}

test("Empty obligations produce an empty plan", () => {
    const plan = buildPlan([]);
    assert.equal(plan.recommended, null);
    assert.equal(plan.ready.length, 0);
    assert.equal(plan.sequence.length, 0);
});

test("Invalid input is rejected", () => {
    assert.throws(() => buildPlan(null), TypeError);
});

test("Only accepted obligations are included", () => {
    const plan = buildPlan([
        task("accepted"),
        task("pending-review", {
            review_status: "pending"
        }),
        task("rejected", {
            review_status: "rejected"
        })
    ]);

    assert.equal(plan.summary.accepted, 1);
    assert.equal(plan.recommended.obligation_id, "accepted");
});

test("Completed and cancelled tasks are excluded", () => {
    const plan = buildPlan([
        task("active"),
        task("completed", { status: "completed" }),
        task("cancelled", { status: "cancelled" })
    ]);

    assert.equal(plan.ready.length, 1);
    assert.equal(plan.summary.completed, 1);
    assert.equal(plan.summary.cancelled, 1);
});

test("Overdue tasks receive first recommendation", () => {
    const plan = buildPlan([
        task("upcoming", { priority: "high" }),
        task("overdue", {
            urgency: "overdue",
            days_remaining: -2
        })
    ]);

    assert.equal(plan.recommended.obligation_id, "overdue");
});

test("Due today ranks before due soon", () => {
    const plan = buildPlan([
        task("soon", { urgency: "due_soon" }),
        task("today", {
            urgency: "due_today",
            days_remaining: 0
        })
    ]);

    assert.equal(plan.recommended.obligation_id, "today");
});

test("Effective priority determines ranking", () => {
    const plan = buildPlan([
        task("medium"),
        task("high", {
            effective_priority: "high"
        })
    ]);

    assert.equal(plan.recommended.obligation_id, "high");
});

test("Earlier deadline wins when urgency and priority match", () => {
    const plan = buildPlan([
        task("later", { days_remaining: 12 }),
        task("earlier", { days_remaining: 5 })
    ]);

    assert.equal(plan.recommended.obligation_id, "earlier");
});

test("In-progress tasks win otherwise equal rankings", () => {
    const plan = buildPlan([
        task("pending"),
        task("started", { status: "in_progress" })
    ]);

    assert.equal(plan.recommended.obligation_id, "started");
});

test("Unfinished prerequisite blocks dependent task", () => {
    const plan = buildPlan([
        task("registration"),
        task("orientation", {
            dependencies: ["registration"],
            urgency: "overdue"
        })
    ]);

    assert.equal(plan.recommended.obligation_id, "registration");
    assert.equal(plan.blocked.length, 1);
    assert.equal(plan.blocked[0].obligation_id, "orientation");
});

test("Completed prerequisite unlocks dependent task", () => {
    const plan = buildPlan([
        task("registration", { status: "completed" }),
        task("orientation", {
            dependencies: ["registration"]
        })
    ]);

    assert.equal(plan.blocked.length, 0);
    assert.equal(plan.recommended.obligation_id, "orientation");
});

test("Multi-level dependencies produce correct sequence", () => {
    const plan = buildPlan([
        task("C", { dependencies: ["B"] }),
        task("B", { dependencies: ["A"] }),
        task("A")
    ]);

    assert.deepEqual(
        plan.sequence.map(t => t.obligation_id),
        ["A", "B", "C"]
    );
});

test("Multiple prerequisites must be completed", () => {
    const plan = buildPlan([
        task("A", { status: "completed" }),
        task("B"),
        task("C", { dependencies: ["A", "B"] })
    ]);

    assert.equal(plan.blocked.length, 1);
    assert.deepEqual(
        plan.blocked[0].prerequisite_ids,
        ["B"]
    );
});

test("Missing prerequisite blocks recommendation", () => {
    const plan = buildPlan([
        task("orientation", {
            dependencies: ["missing"]
        })
    ]);

    assert.equal(plan.recommended, null);
    assert.equal(plan.blocked.length, 1);
    assert.equal(plan.unscheduled.length, 1);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Unresolved prerequisite/
    );
});

test("Cancelled prerequisite does not unlock task", () => {
    const plan = buildPlan([
        task("A", { status: "cancelled" }),
        task("B", { dependencies: ["A"] })
    ]);

    assert.equal(plan.recommended, null);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Unavailable prerequisite/
    );
});

test("Circular dependencies are detected", () => {
    const plan = buildPlan([
        task("A", { dependencies: ["B"] }),
        task("B", { dependencies: ["A"] })
    ]);

    assert.equal(plan.recommended, null);
    assert.equal(plan.blocked.length, 2);
    assert.equal(plan.sequence.length, 0);

    for (const item of plan.blocked) {
        assert.match(
            item.reasons.join(" "),
            /Circular dependency/
        );
    }
});

test("Self-dependency is detected", () => {
    const plan = buildPlan([
        task("A", { dependencies: ["A"] })
    ]);

    assert.equal(plan.recommended, null);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Circular dependency/
    );
});

test("Normalized titles resolve prerequisites", () => {
    const plan = buildPlan([
        task("A", { title: "Submit Registration Form" }),
        task("B", {
            dependencies: [" submit  registration form "]
        })
    ]);

    assert.equal(plan.blocked.length, 1);
    assert.deepEqual(
        plan.blocked[0].prerequisite_ids,
        ["A"]
    );
});

test("Ambiguous titles are not guessed", () => {
    const plan = buildPlan([
        task("A", { title: "Submit form" }),
        task("B", { title: "Submit form" }),
        task("C", { dependencies: ["Submit form"] })
    ]);

    assert.equal(plan.blocked.length, 1);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Ambiguous prerequisite/
    );
});

test("Title matching stays within the source document", () => {
    const plan = buildPlan([
        task("A", {
            title: "Submit form",
            document_id: "notice-2"
        }),
        task("B", {
            dependencies: ["Submit form"]
        })
    ]);

    assert.equal(plan.blocked.length, 1);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Unresolved prerequisite/
    );
});

test("No-deadline tasks remain actionable", () => {
    const plan = buildPlan([
        task("archive", {
            urgency: "no_deadline",
            days_remaining: null
        })
    ]);

    assert.equal(plan.ready.length, 1);
    assert.equal(plan.recommended.obligation_id, "archive");
});

test("Independent tasks remain actionable despite cycles", () => {
    const plan = buildPlan([
        task("A", { dependencies: ["B"] }),
        task("B", { dependencies: ["A"] }),
        task("independent")
    ]);

    assert.equal(
        plan.recommended.obligation_id,
        "independent"
    );
    assert.equal(plan.sequence.length, 1);
    assert.equal(plan.unscheduled.length, 2);
});

test("Recommendations include explanations", () => {
    const plan = buildPlan([
        task("urgent", {
            urgency: "overdue",
            priority: "high"
        })
    ]);

    assert.match(
        plan.recommended.reasons.join(" "),
        /deadline has already passed/
    );

    assert.match(
        plan.recommended.reasons.join(" "),
        /high-priority/
    );
});

test("Planning does not modify original task records", () => {
    const records = [
        task("A"),
        task("B", { dependencies: ["A"] })
    ];

    const original = structuredClone(records);

    buildPlan(records);

    assert.deepEqual(records, original);
});

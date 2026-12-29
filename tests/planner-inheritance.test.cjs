const test = require("node:test");
const assert = require("node:assert/strict");

const { buildPlan } = require(
    "../static/js/planner-engine.js"
);

const { buildDailyPlan } = require(
    "../static/js/daily-planner-engine.js"
);

function task(id, overrides = {}) {
    return {
        obligation_id: id,
        document_id: "inheritance-test",
        title: id,
        review_status: "accepted",
        status: "pending",
        priority: "low",
        effective_priority: "low",
        urgency: "no_deadline",
        days_remaining: null,
        dependencies: [],
        ...overrides
    };
}

function urgent(id, dependencies = []) {
    return task(id, {
        urgency: "due_today",
        priority: "high",
        effective_priority: "high",
        days_remaining: 0,
        dependencies
    });
}

test("Urgent dependent promotes its prerequisite", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"]),
        task("unrelated", {
            urgency: "due_soon",
            days_remaining: 2
        })
    ]);

    assert.equal(
        plan.recommended.obligation_id,
        "approval"
    );

    assert.equal(
        plan.recommended.planning_urgency,
        "due_today"
    );

    assert.equal(
        plan.recommended.planning_priority,
        "high"
    );

    assert.equal(plan.recommended.planning_days_remaining, 0);
});

test("Original urgency and priority remain unchanged", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"])
    ]);

    assert.equal(plan.recommended.urgency, "no_deadline");
    assert.equal(plan.recommended.priority, "low");
    assert.equal(plan.recommended.days_remaining, null);
});

test("Inheritance works across multiple dependency levels", () => {
    const plan = buildPlan([
        task("A"),
        task("B", { dependencies: ["A"] }),
        urgent("C", ["B"])
    ]);

    assert.deepEqual(
        plan.sequence.map(t => t.obligation_id),
        ["A", "B", "C"]
    );

    assert.equal(plan.sequence[0].planning_urgency, "due_today");
    assert.equal(plan.sequence[1].planning_urgency, "due_today");
});

test("Completed prerequisite is not recommended", () => {
    const plan = buildPlan([
        task("approval", { status: "completed" }),
        urgent("application", ["approval"])
    ]);

    assert.equal(plan.recommended.obligation_id, "application");
    assert.equal(plan.ready.length, 1);
});

test("Unavailable prerequisite prevents artificial promotion", () => {
    const plan = buildPlan([
        task("approval"),
        task("identity", { status: "cancelled" }),
        urgent("application", ["approval", "identity"])
    ]);

    assert.equal(plan.recommended.planning_urgency, "no_deadline");
    assert.equal(plan.unscheduled.length, 1);
});

test("Unresolved dependencies do not propagate urgency", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval", "missing"])
    ]);

    assert.equal(plan.recommended.planning_urgency, "no_deadline");
});

test("Circular dependency does not promote independent prerequisite", () => {
    const plan = buildPlan([
        task("approval"),
        task("A", { dependencies: ["B", "approval"] }),
        urgent("B", ["A"])
    ]);

    assert.equal(plan.recommended.obligation_id, "approval");
    assert.equal(plan.recommended.planning_urgency, "no_deadline");
    assert.equal(plan.unscheduled.length, 2);
});

test("Inherited recommendation includes an explanation", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"])
    ]);

    assert.ok(
        plan.recommended.reasons.some(
            reason => reason.includes("supports completion of: application")
        )
    );
});

test("Inheritance does not mutate original obligations", () => {
    const records = [
        task("approval"),
        urgent("application", ["approval"])
    ];

    const original = structuredClone(records);

    buildPlan(records);

    assert.deepEqual(records, original);
});

test("Daily planner respects inherited task ranking", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"]),
        task("unrelated", {
            urgency: "due_soon",
            days_remaining: 2
        })
    ]);

    const daily = buildDailyPlan(
        plan,
        { availableMinutes: 30 },
        { approval: 20, unrelated: 20 }
    );

    assert.equal(daily.focusToday[0].obligation_id, "approval");
    assert.equal(daily.summary.allocatedMinutes, 20);
    assert.equal(daily.blocked.length, 1);
});

test("Missing estimate for urgent prerequisite produces warning", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"])
    ]);

    const daily = buildDailyPlan(plan);

    const warning = daily.urgentAttention.find(
        t => t.obligation_id === "approval"
    );

    assert.ok(warning);
    assert.match(warning.attention_reason, /prerequisite/i);
});

test("Urgent prerequisite exceeding time budget produces warning", () => {
    const plan = buildPlan([
        task("approval"),
        urgent("application", ["approval"])
    ]);

    const daily = buildDailyPlan(
        plan,
        { availableMinutes: 30 },
        { approval: 45 }
    );

    assert.equal(daily.focusToday.length, 0);

    assert.ok(
        daily.urgentAttention.some(
            t => t.obligation_id === "approval"
        )
    );
});

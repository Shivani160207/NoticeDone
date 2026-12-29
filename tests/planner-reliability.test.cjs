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
        document_id: "reliability-test",
        title: id,
        review_status: "accepted",
        status: "pending",
        priority: "low",
        urgency: "no_deadline",
        days_remaining: null,
        dependencies: [],
        ...overrides
    };
}

test("Duplicate accepted obligation IDs are rejected", () => {
    assert.throws(
        () => buildPlan([task("A"), task("A")]),
        /Duplicate obligation ID/
    );
});

test("Missing accepted obligation ID is rejected", () => {
    assert.throws(
        () => buildPlan([task(undefined)]),
        /invalid ID/
    );
});

test("Blank accepted obligation ID is rejected", () => {
    assert.throws(
        () => buildPlan([task("   ")]),
        /invalid ID/
    );
});

test("Unsupported task status is rejected", () => {
    assert.throws(
        () => buildPlan([
            task("A", { status: "unknown" })
        ]),
        /unsupported status/
    );
});

test("Malformed dependency lists block affected tasks", () => {
    for (const dependencies of [
        "approval", {}, null, undefined, 42
    ]) {
        const plan = buildPlan([
            task("A", { dependencies })
        ]);

        assert.equal(plan.recommended, null);
        assert.equal(plan.blocked.length, 1);
        assert.equal(plan.unscheduled.length, 1);
        assert.match(
            plan.blocked[0].reasons.join(" "),
            /Invalid dependency list/
        );
    }
});

test("Invalid dependency entries remain blocked", () => {
    const plan = buildPlan([
        task("A", { dependencies: [null, 42, ""] })
    ]);

    assert.equal(plan.recommended, null);
    assert.equal(plan.blocked.length, 1);
    assert.match(
        plan.blocked[0].reasons.join(" "),
        /Invalid dependency reference/
    );
});

test("Malformed tasks do not block independent valid tasks", () => {
    const plan = buildPlan([
        task("invalid", { dependencies: {} }),
        task("independent")
    ]);

    assert.equal(
        plan.recommended.obligation_id,
        "independent"
    );

    assert.equal(plan.unscheduled.length, 1);
});

test("Malformed dependency chains cannot inherit urgency", () => {
    const plan = buildPlan([
        task("approval"),
        task("invalid", { dependencies: null }),
        task("application", {
            urgency: "due_today",
            priority: "high",
            days_remaining: 0,
            dependencies: ["approval", "invalid"]
        })
    ]);

    assert.equal(
        plan.recommended.planning_urgency,
        "no_deadline"
    );

    assert.equal(plan.unscheduled.length, 2);
});

test("Inherited urgent prerequisite cannot be bypassed", () => {
    const plan = buildPlan([
        task("approval"),
        task("application", {
            urgency: "due_today",
            priority: "high",
            days_remaining: 0,
            dependencies: ["approval"]
        }),
        task("unrelated")
    ]);

    const daily = buildDailyPlan(
        plan,
        { availableMinutes: 30 },
        { approval: 45, unrelated: 10 }
    );

    assert.equal(daily.focusToday.length, 0);
    assert.equal(daily.summary.remainingMinutes, 30);
    assert.equal(daily.later.length, 2);

    assert.ok(
        daily.urgentAttention.some(
            t => t.obligation_id === "approval"
        )
    );
});

test("Multiple prerequisites use accurate explanations", () => {
    const plan = buildPlan([
        task("approval"),
        task("identity"),
        task("application", {
            urgency: "due_today",
            priority: "high",
            days_remaining: 0,
            dependencies: ["approval", "identity"]
        })
    ]);

    assert.equal(plan.ready.length, 2);
    assert.equal(plan.blocked.length, 1);

    for (const item of plan.ready) {
        assert.ok(
            item.reasons.some(
                reason => reason.includes(
                    "supports completion of: application"
                )
            )
        );
    }
});

const test = require("node:test");
const assert = require("node:assert/strict");

const planner = require("../static/js/planner-engine.js");
const daily = require("../static/js/daily-planner-engine.js");

function task(id, overrides = {}) {
    return {
        obligation_id: id,
        document_id: "daily-test",
        title: id,
        review_status: "accepted",
        status: "pending",
        priority: "medium",
        effective_priority: "medium",
        urgency: "upcoming",
        days_remaining: 5,
        dependencies: [],
        ...overrides
    };
}

function build(records, minutes = 60, estimates = {}, energy = "balanced") {
    return daily.buildDailyPlan(
        planner.buildPlan(records),
        {
            availableMinutes: minutes,
            energy
        },
        estimates
    );
}

test("Empty obligations produce an empty daily plan", () => {
    const result = build([]);

    assert.equal(result.focusToday.length, 0);
    assert.equal(result.summary.remainingMinutes, 60);
});

test("Default preferences are valid", () => {
    const settings = daily.normalizePreferences();

    assert.equal(settings.availableMinutes, 60);
    assert.equal(settings.energy, "balanced");
});

test("Exact time budget is fully allocated", () => {
    const result = build(
        [task("a"), task("b")],
        60,
        { a: 30, b: 30 }
    );

    assert.equal(result.focusToday.length, 2);
    assert.equal(result.summary.remainingMinutes, 0);
});

test("Allocation never exceeds available time", () => {
    const result = build(
        [task("a"), task("b")],
        60,
        { a: 40, b: 30 }
    );

    assert.equal(result.summary.allocatedMinutes, 40);
    assert.equal(result.later.length, 1);
});

test("Missing estimates are not fabricated", () => {
    const result = build([task("a")]);

    assert.equal(result.needsEstimate.length, 1);
    assert.equal(result.focusToday.length, 0);
    assert.equal(result.summary.allocatedMinutes, 0);
});

test("Invalid estimates require user input", () => {
    for (const value of [-10, 0, 1.5, "", "abc", null, true, 1441]) {
        const result = build(
            [task("a")],
            60,
            { a: value }
        );

        assert.equal(result.needsEstimate.length, 1);
    }
});

test("Numeric string estimates are supported", () => {
    const result = build(
        [task("a")],
        60,
        { a: "25" }
    );

    assert.equal(result.summary.allocatedMinutes, 25);
});

test("Invalid available time is rejected", () => {
    for (const value of [0, -1, 1441, 1.5, "", "abc", true]) {
        assert.throws(
            () => build([], value),
            RangeError
        );
    }
});

test("Invalid energy preference is rejected", () => {
    assert.throws(
        () => build([], 60, {}, "unknown"),
        RangeError
    );
});

test("All supported energy preferences provide guidance", () => {
    for (const energy of ["gentle", "balanced", "focused"]) {
        const result = build([], 60, {}, energy);

        assert.equal(result.preferences.energy, energy);
        assert.ok(result.energyGuidance.length > 0);
    }
});

test("Energy preference does not override deadline priority", () => {
    const records = [
        task("later"),
        task("urgent", {
            urgency: "due_today",
            days_remaining: 0
        })
    ];

    for (const energy of ["gentle", "balanced", "focused"]) {
        const result = build(
            records,
            60,
            { later: 30, urgent: 30 },
            energy
        );

        assert.equal(
            result.focusToday[0].obligation_id,
            "urgent"
        );
    }
});

test("Overdue obligations are allocated first", () => {
    const result = build(
        [
            task("later"),
            task("overdue", {
                urgency: "overdue",
                days_remaining: -2
            })
        ],
        60,
        { later: 30, overdue: 30 }
    );

    assert.equal(
        result.focusToday[0].obligation_id,
        "overdue"
    );
});

test("Urgent task without estimate is flagged", () => {
    const result = build([
        task("urgent", {
            urgency: "due_today"
        })
    ]);

    assert.equal(result.urgentAttention.length, 1);
    assert.equal(result.needsEstimate.length, 1);
});

test("Urgent task exceeding budget is flagged", () => {
    const result = build(
        [task("urgent", { urgency: "overdue" })],
        30,
        { urgent: 90 }
    );

    assert.equal(result.urgentAttention.length, 1);
    assert.equal(result.later.length, 1);
});

test("Lower-ranked tasks cannot silently bypass urgent tasks", () => {
    const result = build(
        [
            task("urgent", { urgency: "due_today" }),
            task("later")
        ],
        30,
        { urgent: 60, later: 10 }
    );

    assert.equal(result.focusToday.length, 0);
    assert.equal(result.later.length, 2);
});

test("Missing higher-ranked estimate pauses allocation", () => {
    const result = build(
        [
            task("urgent", { urgency: "due_today" }),
            task("later")
        ],
        60,
        { later: 10 }
    );

    assert.equal(result.focusToday.length, 0);
    assert.equal(result.needsEstimate.length, 1);
    assert.equal(result.later.length, 1);
});

test("Blocked tasks are never allocated", () => {
    const result = build(
        [
            task("a"),
            task("b", { dependencies: ["a"] })
        ],
        60,
        { a: 20, b: 20 }
    );

    assert.equal(result.focusToday.length, 1);
    assert.equal(result.blocked.length, 1);
    assert.equal(result.summary.allocatedMinutes, 20);
});

test("Completed prerequisite unlocks daily allocation", () => {
    const result = build(
        [
            task("a", { status: "completed" }),
            task("b", { dependencies: ["a"] })
        ],
        60,
        { b: 20 }
    );

    assert.equal(result.focusToday.length, 1);
    assert.equal(result.focusToday[0].obligation_id, "b");
    assert.equal(result.blocked.length, 0);
});

test("Cancelled prerequisite prevents allocation", () => {
    const result = build(
        [
            task("a", { status: "cancelled" }),
            task("b", { dependencies: ["a"] })
        ],
        60,
        { b: 20 }
    );

    assert.equal(result.focusToday.length, 0);
    assert.equal(result.blocked.length, 1);
});

test("Urgent blocked tasks receive attention warnings", () => {
    const result = build(
        [
            task("a"),
            task("b", {
                urgency: "due_today",
                dependencies: ["a"]
            })
        ],
        60,
        { a: 20, b: 20 }
    );

    assert.equal(result.urgentAttention.length, 1);
    assert.equal(result.urgentAttention[0].obligation_id, "b");
});

test("Unaccepted obligations are excluded", () => {
    const result = build(
        [
            task("a", { review_status: "pending" }),
            task("b", { review_status: "rejected" })
        ],
        60,
        { a: 20, b: 20 }
    );

    assert.equal(result.focusToday.length, 0);
    assert.equal(result.needsEstimate.length, 0);
});

test("Completed and cancelled tasks consume no time", () => {
    const result = build(
        [
            task("a", { status: "completed" }),
            task("b", { status: "cancelled" })
        ],
        60,
        { a: 30, b: 30 }
    );

    assert.equal(result.summary.allocatedMinutes, 0);
});

test("Daily planning does not mutate source data", () => {
    const records = [task("a")];
    const basePlan = planner.buildPlan(records);
    const preferences = {
        availableMinutes: 60,
        energy: "balanced"
    };
    const estimates = { a: 20 };

    const original = structuredClone({
        basePlan,
        preferences,
        estimates
    });

    daily.buildDailyPlan(basePlan, preferences, estimates);

    assert.deepEqual(
        { basePlan, preferences, estimates },
        original
    );
});

test("Invalid base plans are rejected", () => {
    assert.throws(
        () => daily.buildDailyPlan(null),
        TypeError
    );

    assert.throws(
        () => daily.buildDailyPlan({}),
        TypeError
    );
});

test("Invalid estimate containers are rejected", () => {
    const plan = planner.buildPlan([]);

    for (const value of [null, [], "invalid", 20]) {
        assert.throws(
            () => daily.buildDailyPlan(plan, {}, value),
            TypeError
        );
    }
});

test("Daily summary accounts for every active obligation", () => {
    const result = build(
        [
            task("a"),
            task("b"),
            task("c"),
            task("d", { dependencies: ["a"] })
        ],
        30,
        { a: 20, b: 20 }
    );

    const summary = result.summary;

    assert.equal(
        summary.focusCount +
        summary.laterCount +
        summary.estimateCount +
        summary.blockedCount,
        4
    );

    assert.equal(
        summary.allocatedMinutes +
        summary.remainingMinutes,
        summary.availableMinutes
    );
});

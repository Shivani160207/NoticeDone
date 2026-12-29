const test = require("node:test");
const assert = require("node:assert/strict");

const storage = require(
    "../static/js/daily-planner-storage.js"
);

function mockStorage() {
    const data = new Map();

    return {
        getItem(key) {
            return data.get(key) ?? null;
        },

        setItem(key, value) {
            data.set(key, String(value));
        },

        removeItem(key) {
            data.delete(key);
        }
    };
}

function exampleState() {
    return {
        version: 1,
        preferences: {
            availableMinutes: 120,
            energy: "focused"
        },
        estimates: {
            registration: 20,
            resume: 30
        }
    };
}

test("Default state is valid", () => {
    const state = storage.defaultState();

    assert.equal(state.version, 1);
    assert.equal(state.preferences.availableMinutes, 60);
    assert.equal(state.preferences.energy, "balanced");
    assert.deepEqual(state.estimates, {});
});

test("Empty storage returns defaults", () => {
    const store = storage.createStore(mockStorage());

    assert.deepEqual(
        store.load(),
        storage.defaultState()
    );
});

test("Preferences and estimates are saved", () => {
    const store = storage.createStore(mockStorage());

    const result = store.save(exampleState());

    assert.equal(result.persisted, true);
    assert.deepEqual(result.state, exampleState());
});

test("Saved state survives a new store instance", () => {
    const browserStorage = mockStorage();

    storage.createStore(browserStorage)
        .save(exampleState());

    const restored = storage
        .createStore(browserStorage)
        .load();

    assert.deepEqual(restored, exampleState());
});

test("Invalid available time falls back to default", () => {
    const state = exampleState();

    state.preferences.availableMinutes = -20;

    assert.equal(
        storage.sanitizeState(state)
            .preferences.availableMinutes,
        60
    );
});

test("Invalid energy falls back to balanced", () => {
    const state = exampleState();

    state.preferences.energy = "invalid";

    assert.equal(
        storage.sanitizeState(state).preferences.energy,
        "balanced"
    );
});

test("Invalid task estimates are discarded", () => {
    const state = exampleState();

    state.estimates = {
        valid: 25,
        negative: -10,
        zero: 0,
        decimal: 2.5,
        invalid: "abc",
        excessive: 1441,
        boolean: true
    };

    assert.deepEqual(
        storage.sanitizeState(state).estimates,
        { valid: 25 }
    );
});

test("Numeric string estimates are normalized", () => {
    const state = exampleState();

    state.estimates = { registration: "25" };

    assert.deepEqual(
        storage.sanitizeState(state).estimates,
        { registration: 25 }
    );
});

test("Corrupted JSON is safely recovered", () => {
    const browserStorage = mockStorage();

    browserStorage.setItem(
        storage.STORAGE_KEY,
        "{invalid-json"
    );

    const store = storage.createStore(browserStorage);

    assert.deepEqual(
        store.load(),
        storage.defaultState()
    );
});

test("Unsupported storage version is rejected", () => {
    const state = exampleState();

    state.version = 999;

    assert.deepEqual(
        storage.sanitizeState(state),
        storage.defaultState()
    );
});

test("Missing storage supports in-memory planning", () => {
    const store = storage.createStore(null);

    const result = store.save(exampleState());

    assert.equal(result.persisted, false);
    assert.deepEqual(store.load(), exampleState());
});

test("Storage write errors do not crash planning", () => {
    const browserStorage = {
        getItem() {
            throw new Error("Storage unavailable");
        },

        setItem() {
            throw new Error("Quota exceeded");
        }
    };

    const store = storage.createStore(browserStorage);

    const result = store.save(exampleState());

    assert.equal(result.persisted, false);
    assert.deepEqual(store.load(), exampleState());
});

test("Reset clears preferences and estimates", () => {
    const browserStorage = mockStorage();
    const store = storage.createStore(browserStorage);

    store.save(exampleState());

    const result = store.reset();

    assert.equal(result.persisted, true);
    assert.deepEqual(
        store.load(),
        storage.defaultState()
    );

    assert.equal(
        browserStorage.getItem(storage.STORAGE_KEY),
        null
    );
});

test("Reset does not delete unrelated storage", () => {
    const browserStorage = mockStorage();

    browserStorage.setItem("unrelated", "keep");

    const store = storage.createStore(browserStorage);

    store.save(exampleState());
    store.reset();

    assert.equal(
        browserStorage.getItem("unrelated"),
        "keep"
    );
});

test("Unsafe estimate keys are discarded", () => {
    const state = exampleState();

    state.estimates = JSON.parse(
        '{"__proto__":20,"constructor":30,"prototype":40,"safe":15}'
    );

    assert.deepEqual(
        storage.sanitizeState(state).estimates,
        { safe: 15 }
    );
});

test("Returned state cannot mutate stored state", () => {
    const store = storage.createStore(null);

    store.save(exampleState());

    const loaded = store.load();

    loaded.preferences.availableMinutes = 999;
    loaded.estimates.registration = 999;

    assert.deepEqual(store.load(), exampleState());
});

test("Unknown fields are not persisted", () => {
    const state = exampleState();

    state.documentContent = "Do not store";
    state.apiKey = "Do not store";

    assert.deepEqual(
        storage.sanitizeState(state),
        exampleState()
    );
});


test("Failed writes cannot restore stale saved preferences", () => {
    const oldState = storage.defaultState();

    const browserStorage = {
        getItem() {
            return JSON.stringify(oldState);
        },
        setItem() {
            throw new Error("Quota exceeded");
        }
    };

    const store = storage.createStore(browserStorage);

    store.load();

    const result = store.save(exampleState());

    assert.equal(result.persisted, false);
    assert.deepEqual(store.load(), exampleState());
});

test("Failed reset cannot restore stale saved preferences", () => {
    const browserStorage = {
        getItem() {
            return JSON.stringify(exampleState());
        },
        removeItem() {
            throw new Error("Storage unavailable");
        }
    };

    const store = storage.createStore(browserStorage);

    store.load();

    const result = store.reset();

    assert.equal(result.persisted, false);
    assert.deepEqual(
        store.load(),
        storage.defaultState()
    );
});

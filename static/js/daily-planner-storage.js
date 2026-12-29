(function (root) {
    "use strict";

    const engine =
        typeof module !== "undefined" && module.exports
            ? require("./daily-planner-engine.js")
            : root.NoticeDoneDailyPlanner;

    const STORAGE_KEY = "noticedone.dailyPlanner.v1";
    const VERSION = 1;

    function defaultState() {
        return {
            version: VERSION,
            preferences: {
                availableMinutes: 60,
                energy: "balanced"
            },
            estimates: {}
        };
    }

    function sanitizeState(value) {
        const state = defaultState();

        if (
            !value ||
            typeof value !== "object" ||
            value.version !== VERSION
        ) {
            return state;
        }

        const preferences = value.preferences || {};

        const minutes = engine.validateMinutes(
            preferences.availableMinutes,
            1440
        );

        if (minutes !== null) {
            state.preferences.availableMinutes = minutes;
        }

        if (
            ["gentle", "balanced", "focused"]
                .includes(preferences.energy)
        ) {
            state.preferences.energy = preferences.energy;
        }

        if (
            value.estimates &&
            typeof value.estimates === "object" &&
            !Array.isArray(value.estimates)
        ) {
            for (const [id, duration] of Object.entries(
                value.estimates
            )) {
                if (
                    !id.trim() ||
                    ["__proto__", "constructor", "prototype"]
                        .includes(id)
                ) {
                    continue;
                }

                const minutes = engine.validateMinutes(
                    duration,
                    1440
                );

                if (minutes !== null) {
                    state.estimates[id] = minutes;
                }
            }
        }

        return state;
    }

    function getStorage() {
        try {
            return root.localStorage || null;
        } catch {
            return null;
        }
    }

    function createStore(storage = getStorage()) {
        let currentState = defaultState();
        let memoryOnly = false;

        function load() {
            if (!storage || memoryOnly) {
                return sanitizeState(currentState);
            }

            try {
                const raw = storage.getItem(STORAGE_KEY);

                if (raw !== null) {
                    currentState = sanitizeState(
                        JSON.parse(raw)
                    );
                } else {
                    currentState = defaultState();
                }
            } catch {
                // Keep the last usable in-memory state.
            }

            return sanitizeState(currentState);
        }

        function save(value) {
            currentState = sanitizeState(value);

            let persisted = false;

            if (storage) {
                try {
                    storage.setItem(
                        STORAGE_KEY,
                        JSON.stringify(currentState)
                    );

                    persisted = true;
                    memoryOnly = false;
                } catch {
                    // Continue using in-memory preferences.
                    memoryOnly = true;
                }
            }

            return {
                state: sanitizeState(currentState),
                persisted
            };
        }

        function reset() {
            currentState = defaultState();

            let persisted = false;

            if (storage) {
                try {
                    storage.removeItem(STORAGE_KEY);
                    persisted = true;
                    memoryOnly = false;
                } catch {
                    // Reset remains available in memory.
                    memoryOnly = true;
                }
            }

            return {
                state: sanitizeState(currentState),
                persisted
            };
        }

        return Object.freeze({
            load,
            save,
            reset
        });
    }

    const api = Object.freeze({
        STORAGE_KEY,
        VERSION,
        defaultState,
        sanitizeState,
        createStore
    });

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = api;
    } else {
        root.NoticeDoneDailyStorage = api;
    }

})(
    typeof globalThis !== "undefined"
        ? globalThis
        : this
);

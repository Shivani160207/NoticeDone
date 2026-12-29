# NoticeDone — Smart Action Planner

## Purpose

Transform accepted obligations into an explainable,
dependency-aware action plan.

The planner recommends what to do next, identifies blocked
tasks and proposes an ordered sequence of actions.

## Architecture

Accepted Obligations API
    -> Planning Engine
    -> Dependency Resolution
    -> Urgency and Priority Ranking
    -> Recommended Action
    -> Proposed Action Sequence
    -> Smart Planner Workspace

## Implementation

Engine: static/js/planner-engine.js
Tests: tests/planner-engine.test.cjs

The engine supports browser execution and Node.js testing.
It requires no external dependencies or additional AI calls.

## Input Contract

The planner consumes existing obligation records containing:

- obligation_id
- document_id
- title
- review_status
- status
- priority
- effective_priority
- urgency
- days_remaining
- dependencies

Only accepted obligations participate in planning.

Completed and cancelled obligations are excluded from
the active plan but retained for dependency resolution.

## Ranking Policy

Tasks are ranked by:

1. Urgency
2. Effective priority
3. Earliest deadline
4. In-progress status
5. Stable obligation identifier

Urgency classifications follow the backend policy:

- overdue
- due_today
- due_soon
- upcoming
- no_deadline

The planner does not independently redefine deadlines.

## Dependency Resolution

Dependencies resolve using:

1. Explicit obligation identifiers.
2. Normalized exact title matching within the same document.

Completed prerequisites unlock dependent obligations.

Unfinished, cancelled, missing or ambiguous prerequisites
block immediate recommendations.

Circular and self-referencing dependencies are detected.

The planner does not guess ambiguous dependency matches.

## Output Contract

buildPlan(records) returns:

- recommended: highest-ranked currently actionable task
- ready: currently actionable obligations
- blocked: obligations with unresolved prerequisites
- sequence: proposed dependency-aware execution order
- unscheduled: obligations that cannot be safely sequenced
- summary: obligation and task counts

Recommendations include human-readable reasons.

A proposed sequence does not imply that future tasks
are immediately actionable.

## Safety and User Control

- Planning does not modify original records.
- Planning does not change task status.
- Planning does not execute external actions.
- User approval remains mandatory for external execution.
- Missing information must not be fabricated.

## Automated Verification

Run:

    node --test tests/planner-engine.test.cjs

Initial test coverage: 24 tests.

Existing backend regression suite:

    python -m pytest -q

## Current Limitations

- Exact normalized title matching only.
- No semantic dependency inference.
- No automatic prerequisite priority propagation.
- No personalized time estimates yet.
- No calendar availability integration yet.
- No persistent daily plan yet.
- Malformed API records require additional hardening.
- Live API and browser integration remain pending.

## Development Isolation

Branch: feature/smart-action-planner
Baseline: 928491e

Backend extraction reliability is being developed separately.
Existing API contracts must be preserved during integration.

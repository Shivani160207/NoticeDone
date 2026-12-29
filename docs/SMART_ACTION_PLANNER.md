# NoticeDone — Smart Action Planner

## 1. Purpose

Transform accepted obligations into an explainable,
dependency-aware and personalized action plan.

The planner recommends what to do next, identifies blocked
tasks, proposes an execution sequence and helps users plan
their available time without automatically changing obligations.

## 2. Architecture

    Accepted Obligations API
        -> API Response Validation
        -> Smart Planning Engine
        -> Dependency Resolution
        -> Priority Inheritance
        -> Urgency and Priority Ranking
        -> Recommended Action and Proposed Sequence
        -> Personalized Daily Planning Engine
        -> Smart Planner Workspace

    Browser Storage
        -> Saved Time Preferences
        -> Saved Energy Preferences
        -> User-Provided Task Estimates

The planner uses deterministic JavaScript algorithms.
It requires no additional AI inference or Sarvam API calls.

## 3. Implementation Files

### Application

- app.py: Smart Planner route
- templates/base.html: Navigation and shared favicon
- templates/planner.html: Smart Planner workspace
- templates/daily_planner.html: Daily Planner interface

### JavaScript

- static/js/api.js: Backend API communication
- static/js/planner-engine.js: Dependency-aware planning
- static/js/planner.js: Smart Planner UI controller
- static/js/daily-planner-engine.js: Daily time allocation
- static/js/daily-planner-storage.js: Browser persistence
- static/js/daily-planner.js: Daily Planner UI controller

### Styling and Assets

- static/css/planner.css
- static/css/daily-planner.css
- static/images/favicon.svg

### Automated Tests

- tests/planner-engine.test.cjs
- tests/planner-inheritance.test.cjs
- tests/planner-reliability.test.cjs
- tests/daily-planner-engine.test.cjs
- tests/daily-planner-storage.test.cjs

## 4. API Integration

Endpoint:

    GET /api/documents/obligations?review_status=accepted

Expected response:

    {
        "success": true,
        "review_status": "accepted",
        "total_obligations": 0,
        "data": []
    }

The planner consumes existing obligation records containing:

- obligation_id
- document_id
- title
- description
- review_status
- status
- priority
- effective_priority
- urgency
- deadline
- deadline_text
- days_remaining
- dependencies

Only accepted obligations participate in planning.

Supported task statuses:

- pending
- in_progress
- completed
- cancelled

Completed and cancelled obligations are excluded from
active planning but retained for dependency resolution.

The planner uses the existing backend API contract.
No additional planning-specific backend endpoint is required.

## 5. Ranking Policy

Tasks are ranked by:

1. Planning urgency
2. Planning priority
3. Planning days remaining
4. In-progress status
5. Stable obligation identifier

Urgency classifications follow the backend policy:

- overdue
- due_today
- due_soon
- upcoming
- no_deadline

The planner does not independently redefine deadlines.

## 6. Dependency Resolution

Dependencies resolve using:

1. Explicit obligation identifiers.
2. Normalized exact title matching within the same document.

Completed prerequisites satisfy dependencies.

Unfinished prerequisites block immediate execution but may
allow the dependent task to appear later in the proposed sequence.

Cancelled, missing, ambiguous or invalid prerequisites prevent
unsafe recommendations.

Circular and self-referencing dependencies are detected.

The planner does not guess ambiguous dependency matches.

## 7. Priority Inheritance

An urgent dependent obligation can promote the planning
priority of its unfinished prerequisites.

Inheritance supports multiple dependency levels.

Planning metadata includes:

- planning_urgency
- planning_priority
- planning_days_remaining
- priority_inherited_from

Original obligation urgency, priority and deadline remain unchanged.

Inheritance is restricted to structurally resolvable dependency
chains. Invalid or circular chains do not propagate urgency.

The interface displays a Dependency priority indicator and
explains which dependent obligation the prerequisite supports.

## 8. Smart Planner Output

buildPlan(records) returns:

- recommended: highest-ranked currently actionable task
- ready: currently actionable obligations
- blocked: obligations with unfinished or unresolved prerequisites
- sequence: proposed dependency-aware execution order
- unscheduled: obligations that cannot be safely sequenced
- summary: obligation and task counts

Recommendations include human-readable explanations.

A proposed sequence does not imply that future tasks
are immediately actionable.

## 9. Personalized Daily Planning

Users can specify:

- Available minutes
- Energy preference
- Estimated duration for each actionable obligation

Time presets:

- 30 minutes
- 60 minutes
- 120 minutes
- 180 minutes
- Custom duration

Supported available time: 1 to 1440 minutes.

Energy preferences:

- Gentle
- Balanced
- Focused

Energy preferences provide workload guidance without
overriding urgency or dependency requirements.

The Daily Planner categorizes obligations into:

- Focus today
- Plan for later
- Needs an estimate
- Waiting on prerequisites
- Needs your attention

Only currently actionable obligations can receive time allocation.

Missing duration estimates are never fabricated.

Allocation never exceeds available time.

A lower-ranked obligation cannot silently bypass a higher-ranked
obligation that lacks an estimate or exceeds the remaining budget.

Urgent prerequisites receive attention warnings even when their
original obligation has no deadline.

## 10. Browser Persistence

Daily planning preferences and task estimates are stored
locally in the user's browser.

The storage implementation supports:

- Versioned preference data
- Input validation
- Recovery from corrupted JSON
- In-memory fallback when browser storage is unavailable
- Safe preference reset

Preferences and estimates are saved when the user builds
their daily plan.

The plan is recalculated from current accepted obligations.

Preferences are browser-specific and are not synchronized
across devices or user accounts.

## 11. Reliability Safeguards

The planning engine rejects:

- Duplicate accepted obligation identifiers
- Missing or invalid accepted obligation identifiers
- Unsupported accepted obligation statuses

Malformed dependency lists block affected obligations.

Invalid dependency chains do not propagate urgency.

Independent valid obligations remain actionable when
unrelated dependency chains are invalid.

Network and validation failures clear stale recommendations
and prevent misleading task counters.

The Daily Planner preserves saved preferences during
temporary API failures.

The user can recover by refreshing the action plan.

## 12. Safety and User Control

- Planning does not modify original obligation records.
- Planning does not automatically change task status.
- Planning does not execute external actions.
- Blocked obligations cannot receive daily time allocation.
- Missing information must not be fabricated.
- User approval remains mandatory for external execution.
- Synthetic browser tests do not modify the database.

The Smart Planner provides recommendations, not autonomous
execution of external obligations.

## 13. Automated Verification

Run from the repository root:

    source .venv/bin/activate
    node --test tests/*.test.cjs
    python -m pytest -q
    git diff --check

Verified during Phase 3H.2:

- JavaScript tests: 91 passed
- Python tests: 54 passed
- Total automated tests: 145 passed
- Automated failures: 0

JavaScript coverage includes:

- Ranking and deterministic sequencing
- Dependency resolution
- Circular dependency detection
- Priority inheritance
- Time-budget enforcement
- Missing duration handling
- Browser preference persistence
- Invalid obligation records
- Duplicate identifier rejection
- Malformed dependency handling
- Prevention of unsafe urgency propagation

## 14. Browser Verification

Verified during Phase 3:

- Live accepted-obligation integration
- Persistent task status changes
- Dependency completion and cancellation behavior
- Personalized daily time allocation
- Saved estimates and preferences
- Responsive mobile layout
- Explainable recommendations
- Human-readable deadline formatting
- Favicon availability
- Offline failure handling and recovery
- Empty API response rendering
- Invalid API response error state
- Inherited priority visualization
- Inherited urgency attention warnings
- Restoration of original live obligations

Live compatibility: 7 of 7 reported checks passed.
Offline recovery: 6 of 6 reported checks passed.

Synthetic tests verified empty responses, duplicate-ID
error-state behavior and inherited urgency.

The exact duplicate-ID browser exception was not captured
in the submitted screenshots; engine-level rejection
is covered by automated tests.

## 15. Current Limitations

- Exact normalized title matching only.
- No semantic dependency inference.
- No calendar availability integration.
- Task durations require user-provided estimates.
- Preferences are stored locally rather than synchronized.
- Energy preferences provide guidance, not dynamic scheduling.
- Generic error messages do not distinguish network failures
  from invalid obligation data.
- External workflow execution is outside the planner's scope.
- Backend extraction reliability integration remains pending.
- Final integrated end-to-end verification remains pending.

## 16. Development Isolation

Branch: feature/smart-action-planner

Original integration baseline: 928491e

Phase 3G checkpoint: 1cf5f50

Backend extraction reliability is developed separately.

Existing API contracts, saved obligations and review decisions
must be preserved during integration.

Before integration:

1. Fetch the latest remote branches.
2. Review backend changes and API compatibility.
3. Resolve conflicts without discarding either team's work.
4. Run the complete automated regression suite.
5. Perform controlled end-to-end verification.
6. Confirm existing data and preferences remain intact.

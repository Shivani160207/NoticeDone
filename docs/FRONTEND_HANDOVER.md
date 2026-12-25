
# NoticeDone — Frontend Handover

## 1. Project Information

- Project: NoticeDone
- Track: Stop Procrastinating
- Date: December 25, 2026
- Responsibility: Member 2 — Frontend, Voice and UX
- Repository: https://github.com/Shivani160207/NoticeDone
- Frontend branch: feature/frontend-foundation
- Backend branch: feature/backend-ai
- Verified frontend checkpoint: 03434c6

## 2. Completed Frontend Features

- Responsive dashboard.
- Sidebar navigation.
- Document selection and drag-and-drop.
- Multiple document selection.
- File type and size validation.
- Document preview and removal.
- Analysis loading interface.
- Evidence-backed obligation cards using demo data.
- Deadline and priority indicators.
- Accept, edit and reject review controls.
- Obligation filtering.
- Dynamic review statistics.
- Confirmation workflow.
- Extraction reset when selected documents change.

## 3. Frontend File Structure

    templates/
        base.html
        dashboard.html
        documents.html

    static/
        assets/
        css/
            style.css
        js/
            upload.js
            extraction.js

    frontend_dev/
        preview.py

    docs/
        FRONTEND_PLAN.md
        FRONTEND_TESTING.md
        FRONTEND_HANDOVER.md
        API_CONTRACT.md

## 4. File Responsibilities

### templates/base.html

Shared application layout, sidebar navigation,
branding and common frontend resources.

### templates/dashboard.html

Overview dashboard, statistics, next best action
and action queue.

### templates/documents.html

Document selection, preview, extraction results,
evidence display and obligation review interface.

### static/css/style.css

Shared visual design, responsive layouts,
document workspace and extraction workspace styles.

### static/js/upload.js

Document selection, validation, preview,
removal and analysis initiation.

### static/js/extraction.js

Demonstration extraction engine, loading states,
obligation rendering, filtering, editing,
review statistics and confirmation controls.

### frontend_dev/preview.py

Independent Flask development preview server.

This is not the final integrated backend.

## 5. Visual Design System

Preserve the existing NoticeDone visual identity:

- Deep forest-green sidebar.
- Sage-green accents.
- Warm ivory backgrounds.
- White content cards.
- Minimal, accessible interface.
- Consistent typography and spacing.
- Clear loading, empty and error states.
- Red indicators for high-priority obligations.
- Amber indicators for items requiring attention.

The interface should reduce cognitive overload
rather than introduce unnecessary complexity.

## 6. Running the Frontend

In GitHub Codespaces:

    source .venv/bin/activate
    python frontend_dev/preview.py

If the virtual environment is unavailable,
create it and install Flask before starting.

Open forwarded port 5000.

The frontend preview currently operates
independently of the production backend.

## 7. Backend Integration Strategy

1. Verify the latest backend commit.
2. Confirm actual API request and response formats.
3. Create an isolated integration branch.
4. Resolve shared Flask route conflicts.
5. Serve frontend pages and APIs from one application.
6. Connect document upload to the backend.
7. Connect actual document analysis.
8. Map backend responses to existing obligation cards.
9. Connect verified retrieval and status-update APIs.
10. Perform end-to-end integration testing.

Preserve the existing frontend design and
working interactions during integration.

Do not rebuild working frontend or backend
components unnecessarily.

## 8. Required Backend Compatibility Changes

- Align supported file formats with the backend.
- Preserve the 10 MB upload limit.
- Upload multiple documents individually if required.
- Map obligation_id to frontend obligation identifiers.
- Display actual source_evidence.
- Display effective priority and urgency.
- Handle missing or unspecified deadlines.
- Display duplicate and confirmation warnings.
- Hide unavailable page references.
- Handle processing failures and retry states.
- Prevent duplicate submissions.

Accept, edit and reject decisions must remain
explicitly temporary until their persistence
endpoints are implemented and verified.

## 9. GitHub Collaboration Rules

- Member 1 develops on feature/backend-ai.
- Member 2 develops on feature/frontend-foundation.
- Coordinate changes to shared application files.
- Use an isolated branch for initial integration.
- Review merge conflicts before resolving them.
- Preserve recoverable Git checkpoints.
- Do not force-push shared branches.
- Merge into main only after team review and testing.

## 10. Security and Privacy

Never commit:

- Sarvam API keys.
- OAuth credentials.
- Access tokens.
- Environment files containing secrets.
- Local databases containing user information.
- Uploaded private documents.
- Virtual environments.

API keys must remain on the server.

Keep Codespaces forwarded ports private during
development.

External actions must require user approval.

## 11. Current Limitations

- Extraction results currently use fictional data.
- Actual AI responses are not connected.
- Review decisions are temporary.
- Persistent task management is not connected.
- Page-level evidence is not currently available.
- Voice assistant is pending.
- Intelligence graph is pending.
- Smart planner is pending.
- External integrations are pending.
- End-to-end integration testing is pending.

## 12. Upcoming Frontend Milestones

December 26:
- Actual AI extraction integration.
- Evidence validation interface.
- Persistent obligation management.

December 27:
- Multilingual voice assistant.
- Intelligence graph visualization.

December 28:
- Smart planner.
- Approval interface.
- Task integration interface.

December 29:
- End-to-end testing.
- Progress analytics.
- UI polish and accessibility.

December 30:
- Deployment.
- Demonstration preparation.
- Final documentation and submission.

The schedule may be adjusted according to
backend readiness and integration results.

## 13. Handover Status

Frontend foundation: Ready.

Demonstration workflow: Tested.

Actual backend integration: Pending verification
of the latest backend implementation on GitHub.

NoticeDone
From Notice to Action. From Action to Done.


# NoticeDone — Backend API Contract

## 1. Project Information

- Project: NoticeDone
- Date: December 25, 2026
- Frontend branch: feature/frontend-foundation
- Backend branch: feature/backend-ai
- Frontend checkpoint: 03434c6
- Last inspected backend checkpoint: 1a646e8
- Contract version: 0.1
- Status: Preliminary, awaiting integration verification

This document records the API contract communicated
by Member 1. The latest implementation must be
verified before production integration.

## 2. Application Architecture

Browser Frontend
    |
Flask Application
    |
REST API Endpoints
    |
Sarvam AI Services
    |
Obligation Intelligence Engine
    |
SQLite Database

The final application should serve frontend pages
and backend APIs through a single Flask application.

## 3. API Endpoint Summary

| Method | Endpoint | Status |
|---|---|---|
| GET | /health | Present in inspected branch |
| POST | /api/documents/upload | Present in inspected branch |
| POST | /api/documents/analyze | Tested by Member 1; awaiting verification |
| GET | To be confirmed | Obligation retrieval |
| PATCH | To be confirmed | Task-status update |

Accept, edit and reject endpoints are currently
under backend development.

## 4. Health Check

Method: GET

Endpoint:

    /health

Expected response:

    {
        "status": "healthy"
    }

Purpose:

- Verify backend availability.
- Identify server connectivity problems.
- Support integration testing.

## 5. Document Upload

Method: POST

Endpoint:

    /api/documents/upload

Content-Type:

    multipart/form-data

Request fields:

| Field | Type | Required |
|---|---|---|
| file | PDF or image | Yes |
| language | Language code | Confirm default |

Example language:

    en-IN

Reported supported formats:

- PDF
- PNG
- JPG
- JPEG

Maximum reported file size: 10 MB.

The frontend currently also supports WEBP.
WEBP must be disabled for live upload unless
backend support is confirmed.

Reported response fields:

    document_id
    filename
    job_id
    status
    extracted_text

The exact response structure and nesting
must be confirmed during integration.

For multiple selected documents, the frontend
should upload each file separately unless
batch upload support is implemented.

## 6. Document Analysis

Method: POST

Endpoint:

    /api/documents/analyze

Content-Type:

    application/json

Request example:

    {
        "document_id": "document-uuid"
    }

Expected backend processing:

1. Retrieve extracted document text.
2. Analyse the text using Sarvam 105B.
3. Extract actionable obligations.
4. Validate source evidence.
5. Calculate priority and urgency.
6. Identify duplicate obligations.
7. Persist results in SQLite.
8. Return structured analysis results.

Reported additional response fields:

- document_type
- document_title
- eligibility_requirements
- required_documents
- important_events

The complete response envelope remains
subject to verification.

## 7. Obligation Data Model

Example reported by Member 1:

    {
        "obligation_id": "uuid",
        "title": "Submit online internship application",
        "description": "Submit the online application",
        "deadline": "2026-12-29",
        "deadline_text": "29 December 2026, 5:00 PM IST",
        "priority": "high",
        "effective_priority": "high",
        "urgency": "upcoming",
        "days_remaining": 4,
        "required_actions": [],
        "dependencies": [],
        "source_evidence": "Exact evidence from the document",
        "confidence": 1.0,
        "requires_confirmation": false,
        "is_duplicate": false,
        "duplicate_of": null,
        "status": "pending"
    }

This example is illustrative and does not
represent an actual extracted obligation.

## 8. Frontend Field Mapping

| Backend field | Frontend usage |
|---|---|
| obligation_id | Unique obligation identifier |
| title | Obligation card heading |
| description | Task description |
| deadline | Deadline sorting and filtering |
| deadline_text | Original deadline wording |
| priority | Original priority |
| effective_priority | Displayed calculated priority |
| urgency | Urgency indicator |
| days_remaining | Remaining time |
| required_actions | Required action checklist |
| dependencies | Related requirements |
| source_evidence | Original textual evidence |
| confidence | Extraction confidence |
| requires_confirmation | Review warning |
| is_duplicate | Duplicate warning |
| duplicate_of | Related obligation identifier |
| status | Task completion state |

Missing fields must be handled gracefully.

The frontend must not invent deadlines,
confidence values or source evidence.

Page-level references must not be displayed
unless provided by the actual backend.

## 9. Obligation Retrieval

Member 1 reports successful testing of
obligation retrieval using SQLite.

The following details are pending confirmation:

- Exact GET endpoint.
- Required query parameters.
- Document-specific retrieval.
- Retrieval of all obligations.
- Response structure.
- Pagination and filtering support.

Do not assume an endpoint before confirmation.

## 10. Task-Status Updates

Member 1 reports successful testing of
task-status updates.

Pending confirmation:

- Exact PATCH endpoint.
- Request body.
- Supported status values.
- Response structure.
- Invalid status handling.

The frontend should update persistent task
status only after successful API confirmation.

## 11. Review Actions

The following endpoints are under development:

- Accept obligation.
- Edit obligation.
- Reject obligation.

Until these endpoints are available,
frontend review decisions remain temporary.

The interface must not imply that temporary
review decisions have been saved to SQLite.

## 12. Intelligence Graph

Current reported backend capabilities:

- Priority calculation.
- Urgency calculation.
- Duplicate identification.
- Dependencies represented as strings.

Pending capabilities:

- Formal graph nodes and edges.
- Cross-document relationships.
- Dependency identifiers.
- Conflicting deadline detection.
- Graph retrieval API.

The final visualization must use actual
backend relationships when available.

## 13. Voice Assistant

Planned technologies:

- Saaras v4 for speech recognition.
- Sarvam AI for reasoning.
- Bulbul v4 Flash for speech synthesis.

Voice API endpoints and request formats
will be documented after implementation.

Microphone access must require user permission.

## 14. Error Handling

Reported HTTP status codes:

| Code | Meaning |
|---|---|
| 400 | Invalid request |
| 404 | Resource not found |
| 500 | Processing failure |

Additional recommended handling:

| Code | Meaning |
|---|---|
| 413 | Upload exceeds permitted size |
| 429 | API rate limit |
| 503 | Service temporarily unavailable |

Additional status codes are recommendations,
not verified backend behavior.

Frontend requirements:

- Display understandable error messages.
- Preserve selected documents on failure.
- Provide appropriate retry options.
- Prevent repeated submissions.
- Never silently replace failed API responses
  with fictional demonstration results.
- Avoid exposing internal server errors.

## 15. Processing States

The backend currently operates synchronously
from the frontend's perspective.

The frontend should support these UI states:

- Ready.
- Uploading.
- Extracting document text.
- Analysing obligations.
- Review required.
- Completed.
- Failed.

These are frontend display states, not
confirmed backend status enumeration values.

## 16. Security Requirements

Required backend environment variable:

    SARVAM_API_KEY

Optional environment variable:

    FLASK_DEBUG

Security rules:

- API keys remain server-side.
- Never expose secrets in JavaScript.
- Never commit environment secrets.
- Validate uploaded files on the server.
- Keep development ports private.
- Do not expose private document contents.
- Require explicit approval before executing
  external emails or calendar actions.

## 17. Integration Acceptance Checklist

- [ ] Latest backend commit verified.
- [ ] Backend health endpoint responds.
- [ ] Valid PDF upload succeeds.
- [ ] Valid image upload succeeds.
- [ ] Invalid file is rejected.
- [ ] Oversized file is rejected.
- [ ] Actual document text is extracted.
- [ ] Actual obligations are returned.
- [ ] Source evidence matches original text.
- [ ] Missing deadlines are handled.
- [ ] Duplicate warnings are displayed.
- [ ] Multiple documents are processed.
- [ ] Saved obligations can be retrieved.
- [ ] Task status persists after refresh.
- [ ] API errors are handled correctly.
- [ ] Demo results are not presented as real.
- [ ] Existing frontend functionality remains intact.
- [ ] No credentials are exposed.

All checklist items remain pending until
verified in the integrated application.

## 18. Contract Maintenance

Both team members must coordinate changes
to API endpoints and response structures.

Update this document whenever:

- New endpoints are introduced.
- Request fields change.
- Response structures change.
- Supported file formats change.
- Review persistence becomes available.
- Intelligence graph APIs become available.
- Voice and external integrations are added.

NoticeDone
From Notice to Action. From Action to Done.

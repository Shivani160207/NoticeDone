# NoticeDone

### From Notice to Action. From Action to Done.

An AI-powered, multilingual obligation management system that transforms complex notices into actionable, evidence-backed tasks and personalized execution plans.

Built for the Sarvam Year-End Hackathon 2026.

## The Problem

Important instructions are often buried inside lengthy institutional notices, PDFs and administrative documents.

Students and professionals frequently struggle with:

- Identifying mandatory actions.
- Understanding deadlines and eligibility requirements.
- Managing interconnected obligations.
- Prioritizing urgent responsibilities.
- Overcoming language and accessibility barriers.
- Turning information into meaningful action.

Traditional document summarization explains information but does not necessarily help users complete their responsibilities.

NoticeDone bridges this gap.

## Our Solution

NoticeDone converts unstructured documents into structured obligations, validates deadlines against source evidence, identifies dependencies and recommends practical next steps.

The system combines AI-powered document intelligence with deterministic planning and human-controlled decision-making.

## Core Features

### 1. Document Intelligence

- PDF and image uploads.
- Sarvam-powered document extraction.
- Multi-section document processing.
- Persistent document history.
- AI identification of actionable obligations.
- Extraction of deadlines, required actions and prerequisites.

### 2. Evidence-Backed Obligation Extraction

- Supporting evidence from original documents.
- Original and normalized deadline representation.
- Confidence and confirmation requirements.
- Deadline and evidence validation.
- Mandatory versus optional requirement identification.
- Historical deadline preservation.
- Human review, editing, acceptance and rejection.

### 3. Intelligent Obligation Management

- Persistent task management.
- Pending, in-progress, completed and cancelled states.
- Dynamic deadline urgency.
- Effective priority calculation.
- Duplicate-retry protection.
- Live dashboard and progress tracking.

### 4. Obligation Intelligence Graph

An interactive visual network connecting source documents,
accepted obligations and their prerequisites.

- Clickable document and obligation nodes.
- Evidence and deadline inspection.
- Dependency visualization.
- Unresolved prerequisite identification.
- Relationship highlighting.
- Urgent, blocked and completed filters.
- Zoom, pan and reset controls.

### 5. Smart Action Planner

A deterministic planning engine that recommends actionable
responsibilities based on urgency, priority and dependencies.

- Dependency-aware task sequencing.
- Circular dependency detection.
- Missing prerequisite handling.
- Priority inheritance.
- Explainable recommendations.
- Personalized daily planning.
- User-defined time budgets and task estimates.
- Energy preference guidance.
- Persistent planning preferences.

Blocked obligations are not recommended as immediately executable.

### 6. Multilingual Voice Intelligence

Powered by Sarvam AI.

Supported languages:

- English
- Hindi
- Kannada

Capabilities:

- Microphone recording interface.
- Audio file upload.
- Speech-to-text integration.
- Editable transcription.
- Text-to-speech generation.
- Audio playback.

Live speech generation has been verified in all three languages.
Speech-to-text service and route tests pass, while live
transcription verification remains pending.

## How It Works

1. Upload a notice.
2. Extract document content using Sarvam AI.
3. Identify obligations, deadlines and supporting evidence.
4. Review, edit and accept relevant obligations.
5. Explore relationships through the Intelligence Graph.
6. Generate a dependency-aware action plan.
7. Customize a daily plan using available time.
8. Track progress through persistent task management.

## System Architecture

```mermaid
flowchart TD
    A[PDF or Image Notice] --> B[Sarvam Document Processing]
    B --> C[AI Obligation Extraction]
    C --> D[Deadline and Evidence Validation]
    D --> E[Human Review and Approval]
    E --> F[(SQLite Persistence)]
    F --> G[Live Dashboard]
    F --> H[Obligation Intelligence Graph]
    F --> I[Smart Action Planner]
    I --> J[Personalized Daily Plan]
    J --> K[Task Progress Management]
    K --> F
    L[Voice Interface] --> M[Sarvam Speech-to-Text]
    M --> N[Editable Transcript]
    N --> O[Sarvam Text-to-Speech]
    O --> P[Multilingual Audio Playback]
```

## Sarvam AI Integration

| Capability | Technology |
|---|---|
| Document processing | Sarvam Document Intelligence |
| Obligation extraction | sarvam-105b |
| Speech recognition | saaras:v4 |
| Speech generation | bulbul:v4-flash |
| Supported voice languages | English, Hindi, Kannada |

Sarvam AI enables document understanding and multilingual
speech capabilities. Deterministic application logic handles
task prioritization, dependency resolution and daily planning.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, Flask |
| Templates | Jinja2 |
| Database | SQLite |
| AI | Sarvam AI SDK |
| Graph visualization | Native SVG |
| Document processing utilities | Pillow, PyMuPDF |
| Backend testing | pytest |
| JavaScript testing | Node.js Test Runner |
| Development | GitHub Codespaces |

## Responsible AI and Human Control

NoticeDone keeps users in control of extracted obligations.

- AI-generated obligations require user review.
- Supporting evidence is displayed for verification.
- Ambiguous prerequisites are not guessed.
- Users can edit or reject extracted obligations.
- Planning does not fabricate task duration estimates.
- Blocked tasks remain blocked until prerequisites are satisfied.
- External actions are not executed automatically.
- API credentials remain server-side.

## Getting Started

### Prerequisites

- Python 3
- Node.js
- Sarvam AI API key

### Installation

```bash
git clone -b integration/submission-ready https://github.com/Shivani160207/NoticeDone.git
cd NoticeDone

python -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt
```

For Windows PowerShell, activate the environment using:

```powershell
.venv\Scripts\Activate.ps1
```

### Configuration

Create a local `.env` file containing:

```env
SARVAM_API_KEY=your_api_key_here
```

Never commit API credentials or private documents.

### Run the Application

```bash
python -m flask --app app run --host=0.0.0.0 --port=5000
```

Open http://localhost:5000.

For GitHub Codespaces, open the forwarded port 5000.

The application is a hackathon development prototype.
Keep the forwarded port private.

## Application Pages

| Route | Purpose |
|---|---|
| / | Live overview dashboard |
| /documents | Document intelligence and obligation review |
| /obligations | Persistent task management |
| /graph | Obligation Intelligence Graph |
| /planner | Smart Action Planner |
| /voice | Multilingual voice interface |

## Testing and Validation

Final automated regression results:

| Test suite | Passed | Failed |
|---|---:|---:|
| Python | 76 | 0 |
| JavaScript | 121 | 0 |
| Total | 197 | 0 |

Run the tests:

```bash
pip install pytest
python -m pytest -q
node --test tests/*.test.cjs
```

Automated coverage includes document processing, deadline
validation, database persistence, review operations, voice
service behavior, task intelligence, dependency resolution,
graph generation and personalized daily planning.

Live browser verification includes the core document workflow,
persistent task management, planner, interactive graph and
multilingual speech generation.

## Current Limitations

- Live speech-to-text verification remains pending.
- Updated extraction safeguards require additional live
  document validation.
- Large graph layouts require further optimization.
- Production authentication and deployment hardening
  are outside the current prototype scope.
- Gmail, Google Calendar and external task integrations
  are not implemented in the current MVP.

## Future Scope

- User-approved Gmail draft creation.
- Google Calendar and external task synchronization.
- Voice-driven obligation management.
- Multilingual document summaries.
- Proactive deadline reminders.
- Production authentication and secure user-specific storage.
- Enhanced graph visualization and accessibility.

## Team

A two-member development team.

- Frontend, dashboard, obligation workspace, graph,
  planning engine, voice interface and system integration.
- Backend architecture, Sarvam AI integration, document
  processing, extraction validation, persistence and voice APIs.

## Vision

NoticeDone aims to make important responsibilities easier
to understand, organize and complete, regardless of document
complexity or language barriers.

**Less remembering. More meaningful progress.**

**NoticeDone — From Notice to Action. From Action to Done.**

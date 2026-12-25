# PDF Chatbot — Offline-First AI PDF Study & Chat Workspace

An offline-first RAG (Retrieval-Augmented Generation) web app that turns your PDFs into a searchable knowledge base: chat with grounded, page-cited answers, organise your library, save notes, and generate exam-style quizzes (**MCQ**, **True/False**, **Short answer**) from your documents.

Works with **zero API keys** — local embeddings and extractive quiz generation run on your machine. Optional OpenAI-compatible LLM / embedding endpoints can be configured for richer answers.

## Features

- **Library & collections** — upload PDFs, watch ingestion progress, preview documents, group them into collections.
- **Grounded chat (SSE streaming)** — hybrid retrieval (local dense embeddings + BM25 keyword search, reciprocal-rank fusion), inline page citations, and refusal when the evidence is missing.
- **Quiz generator** — 5–30 questions, Easy / Medium / Hard / Mixed difficulty, MCQ / True-False / Short-answer / Mixed formats, optional countdown timer, keyboard shortcuts, server-side grading, explanations with page citations, topic breakdown, "Save mistakes" to the notebook, retake and "Try similar quiz".
- **Saved notebook** — bookmark chat answers and quiz mistakes, tag and search them.
- **History & dashboard** — conversation history, storage usage and study stats.
- **Platform & admin suite** — Alembic migrations, RBAC (`user` / `moderator` / `admin` / `super_admin`), audit logs, user management, content moderation, ingestion jobs & storage hygiene, runtime AI/RAG settings, RAG playground, feedback triage, plans, feature flags, announcements, analytics, system health, Prometheus `/metrics`, JSON logs.
- **Study suite** — SM-2 spaced-repetition flashcards (generated from documents, notes, or missed quiz answers with Anki CSV export), quiz progress/resume, weak-area drills, study analytics, notes editor with Markdown/PDF/Anki export, slash-command prompt library, evidence confidence and "Why this answer?" grounding panel.
- **Document intelligence** — comparison matrix with cell citations and MD/CSV/PDF export, global scoped search, document summaries/insights/starter questions, bbox PDF highlights, multi-format upload (PDF, DOCX, PPTX, XLSX, TXT, MD, CSV), URL import with SSRF protection, document versions.
- **Collaboration & security** — share links with passwords/expiry/view counts, team workspaces with roles and invites, TOTP two-factor auth with recovery codes, email verification, SMTP reset/verification mail, API keys, signed webhooks, optional Redis rate limiting/ingestion queue.
- **iOS-inspired UI** — Tailwind CSS v4, motion animations, command palette (`⌘K`), responsive mobile tab bar.

## Tech stack

| Layer | Stack |
| --- | --- |
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, framer-motion, react-pdf |
| Backend | FastAPI, SQLAlchemy 2, Alembic, SQLite (PostgreSQL + pgvector optional), PyMuPDF, pdfplumber, argon2-cffi, PyJWT, optional Redis |
| Deployment | Docker Compose (web + api + PostgreSQL/pgvector + Redis), see [DEPLOYMENT.md](DEPLOYMENT.md) |
| Retrieval | Local dense embeddings + BM25 keyword search, reciprocal-rank fusion; optional OpenAI-compatible LLM / embeddings; optional Tesseract OCR |

## Project structure

```
.
├── backend                  # FastAPI backend
│   ├── app
│   │   ├── api              # Route modules (auth, documents, conversations, quiz, saved, …)
│   │   ├── core             # Config, DB, security, middleware, storage, rate limiting
│   │   └── services         # Ingestion, retrieval, RAG, quiz generator, embeddings, export
│   ├── alembic              # Database migrations
│   ├── tests                # pytest suite
│   ├── data                 # Local SQLite DB + uploads (git-ignored, auto-created)
│   └── run.py               # Uvicorn entry point
├── frontend                 # Next.js frontend
│   └── src
│       ├── app              # Routes: (auth), (app)/dashboard, library, chat, quiz, saved, …
│       ├── components       # UI kit, layout, chat, quiz, pdf, collections
│       └── lib              # API client, types, formatting helpers
└── README.md
```

## Getting started

### Prerequisites

- Python 3.12+
- Node.js 20+ and npm

### 1. Backend (API)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

- API: <http://127.0.0.1:8000> · Swagger docs: <http://127.0.0.1:8000/docs>
- On first start the demo workspace is seeded automatically (sample PDFs, collections, conversations and a demo account).

### 2. Frontend (Web)

```bash
cd frontend
npm install
npm run dev
```

- App: <http://localhost:3000>
- `/api/*` is proxied to `http://127.0.0.1:8000` (override with `API_PROXY_TARGET`).

### Demo account

| Email | Password |
| --- | --- |
| `demo@pdfchat.app` | `Demo1234!` |

On the login page, click **Use demo** to fill these credentials.

## Configuration

Settings are read from environment variables or `.env` files at the repository root / `backend/.env`. Every setting has a sensible local default.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | Set to `production` to disable demo seeding |
| `SECRET_KEY` | dev placeholder | JWT signing key — change in production |
| `DATABASE_URL` | SQLite `backend/data/pdfchat.db` | SQLAlchemy database URL |
| `DATA_DIR` | `backend/data` | Uploaded files and storage root |
| `CORS_ORIGINS` / `FRONTEND_URL` | `http://localhost:3000` | Frontend origin(s) |
| `SEED_DEMO_ON_STARTUP` | `true` | Seed the sample workspace on startup |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | `demo@pdfchat.app` / `Demo1234!` | Demo account credentials |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | empty | Optional OpenAI-compatible chat model (empty = local extractive mode) |
| `EMBEDDING_BASE_URL` / `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` | empty | Optional embeddings endpoint |
| `STORAGE_BACKEND` | `local` | `local` or `s3` |
| `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GOOGLE_CLIENT_SECRET` | empty | Optional Google OAuth (scaffolded, not wired end-to-end) |

## New Apple-style frontend

The `frontend/` directory is the new Apple HIG-inspired UI backed by this repo's FastAPI API:
- Auth pages: login (password, Google OAuth, optional Firebase Google sign-in), signup with invite support, forgot/reset password, email verification.
- Workspace pages: dashboard, library (multi-format upload, processing polling, password-protected PDF unlock), chat (SSE streaming + PDF viewer + citations), global search, compare, All Q&A extraction, quiz, flashcards, study analytics, history, saved notes/share links, workspaces, developer API keys/webhooks, settings (change password, preferences, sessions, delete account).
- Admin console: overview, users/quotas/roles, system limits, audit preview, document_compare feature flag.

Firebase Authentication is scaffolded and ready for keys — see [docs/FIREBASE_AUTH_SETUP.md](docs/FIREBASE_AUTH_SETUP.md) and `frontend/.env.example` / `backend/.env.example`.

## Quiz generator

- Questions are **generated locally** from your indexed PDF chunks — no API key needed — and every question carries a source document + page citation.
- `mixed` format follows an exam-style split: roughly 50% multiple choice, 25% true/false and 25% short answer.
- Answers are graded **server-side** (one submission per attempt); the passing score is 70%.
- Optional timer: 1 minute per question; the quiz auto-submits when time runs out. Answers and the deadline are stored in `localStorage` so a page reload does not lose progress.
- **Save mistakes** writes a markdown review note to the Saved notebook with `quiz` and `mistakes` tags.

## Testing

```bash
# API test suite
cd backend
.venv\Scripts\python.exe -m pytest        # Windows
# or: .venv/bin/python -m pytest

# Frontend typecheck
cd frontend
npm run typecheck
```

- **Testing**: see [docs/PROJECT_SKILLS_AND_MCP.md](docs/PROJECT_SKILLS_AND_MCP.md) for project skills and MCP setup.
- **NVIDIA NIM / Redis**: set `LLM_*`, `EMBEDDING_*`, `RERANKER_*` for NIM; set `REDIS_URL` + `INGESTION_MODE=redis` for shared queue/rate limits/cache. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Known limitations

- Google OAuth is scaffolded but not wired end-to-end; Apple sign-in returns 501.
- The local quiz generator is extractive: distractors are template-generated and very small documents (few chunks) yield fewer questions.
- OCR for scanned PDFs uses Tesseract when it is installed on the machine.

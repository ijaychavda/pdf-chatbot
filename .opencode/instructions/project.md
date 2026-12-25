# PDFChat project instructions

PDFChat is a local-first RAG workspace for PDFs and other documents. The backend lives in `backend/` (FastAPI, SQLAlchemy/Alembic, PDF parsers). The frontend lives in `frontend/` (Next.js 15, React 19, Tailwind v4). Keep them separate and keep tests, typecheck, and build passing.

The RAG flow is: upload → parse/chunk → embed → store vectors (SQLite JSON or Postgres/pgvector) → hybrid retrieval (dense + keyword RRF) → optional rerank → grounded generation (NVIDIA NIM or local extractive) → citations and grounding metadata. The target provider is NVIDIA NIM through the OpenAI-compatible `LLM_*`, `EMBEDDING_*`, and reranker settings. Never commit real keys; `.env` and `.env.*` are ignored.

Redis is optional. With `REDIS_URL` and `INGESTION_MODE=redis`, it runs the shared ingestion queue, rate limits, and provider query-embedding cache.

Follow `ponytail` discipline: read callers first, fix the shared cause once, and do not add a dependency or abstraction without a reason. For multi-file work, use `ruflo` memory/routing when useful. Before finishing, run the `pdfchat-verify` checklist. Use `ponytail-review` on the diff and `ponytail-audit` for whole-repo health. Use MCP `context7` for library/API docs and `apper` for app/deployment tasks or connector health.

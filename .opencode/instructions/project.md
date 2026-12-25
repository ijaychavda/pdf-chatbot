# PDFChat project instructions

Project: local-first RAG PDF chat workspace.
Stack: FastAPI + SQLAlchemy/Alembic + PDF parsers in `backend/`; Next.js 15 + React 19 + Tailwind v4 in `frontend/`.

- Keep `backend/` and `frontend/` separate; preserve existing tests, typecheck and build.
- RAG workflow: upload → parse/chunk → embed → store vectors (SQLite JSON or Postgres/pgvector) → hybrid retrieve (dense + keyword RRF) → optional rerank → grounded generation (NVIDIA NIM or local extractive) → citations/grounding metadata.
- AI provider target: NVIDIA NIM via OpenAI-compatible `LLM_*`, `EMBEDDING_*` and reranker settings. Never commit real keys; `.env` and `.env.*` are ignored.
- Redis is optional: enable with `REDIS_URL` + `INGESTION_MODE=redis` for the shared ingestion queue, rate limits and provider query-embedding cache.
- Minimal-change discipline (`ponytail`): read callers first, change the shared root cause once, no new dependencies without need. Keep error handling, validation and security intact.
- For multi-step or multi-file work, use `ruflo` memory/routing when useful. Before finishing, run the verification checklist in the `pdfchat-verify` skill; use `ponytail-review` on the diff and `ponytail-audit` for whole-repo health.
- Use MCP `context7` to verify library/API details before changing integrations; use `apper` for app/deployment tasks or connector health.

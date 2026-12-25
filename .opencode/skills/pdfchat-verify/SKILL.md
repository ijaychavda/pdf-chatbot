---
name: PDFChat Verify
description: End-to-end verification checklist for the PDFChat project — backend tests, frontend typecheck/build, API/browser smoke flows, Redis queue/cache checks, NVIDIA NIM mock or live checks, admin permissions, and security checks.
---

# Verify PDFChat end to end

Use before shipping any change to this repository.

## Required checks

1. **Backend tests**
   ```bash
   cd backend
   .venv/bin/python -m pytest -q -p no:cacheprovider --disable-warnings
   ```
2. **Frontend typecheck + production build**
   ```bash
   cd frontend
   npx tsc --noEmit --incremental false
   npm run build
   ```
3. **Workflow smoke** (fresh temp SQLite, backend + frontend dev proxy):
   - register/login → upload multi-page PDF → document ready with page/chunk counts
   - query → SSE `sources`/`token`/`done`, citations, grounding embedding_model
   - refusal path for unanswerable question
   - settings save/secret masking, admin guard (anonymous 401/403), admin pages load
4. **Role matrix** if admin/auth touched:
   - anonymous → 401/403 on `/api/v1/admin/*`
   - user → admin UI blocked; moderator → only overview/users/content/jobs/security, read-only users/security, admin-only pages blocked without API calls
   - super_admin → all admin pages/actions
5. **Redis** when enabled:
   ```bash
   redis-cli ping
   # start API with REDIS_URL=redis://127.0.0.1:6379/0 INGESTION_MODE=redis
   # upload a file and confirm it reaches ready; check pdfchat:ingestion:queue is consumed
   ```
6. **NIM provider** without a live key: use a local OpenAI-compatible mock server for `/v1/embeddings`, `/v1/chat/completions`, `/v1/ranking`; set `LLM_*`, `EMBEDDING_*`, `RERANKER_*` to it; verify provider model id, `reranked` grounding, streamed answer and citations. With a live key, use Admin → AI & Plans → Test llm/embedding.
7. **Browser** (if available): landing/login/signup, dashboard upload, chat answer/rating/share, library save, settings avatar, admin pages; check console errors.

## Rules

- Do not claim live NIM/Firebase/Postgres/Docker verification without real credentials/environment.
- Never commit `.env*` (except `.env.example`), keys, DB files or `__pycache__`.
- Use `ponytail-review` on the diff and `ponytail-audit` for full repo health when requested.
- Use MCP `apper` for application/deployment checks and `context7` for library documentation.

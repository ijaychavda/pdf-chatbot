# Deployment guide

PDFChat ships as two services (FastAPI API + Next.js web) with optional PostgreSQL/pgvector, Redis, S3-compatible storage, SMTP, and OpenAI-compatible AI providers.

## Docker Compose (recommended)

1. Create a `.env` file next to `docker-compose.yml`:

```dotenv
SECRET_KEY=replace-with-a-long-random-string
POSTGRES_PASSWORD=replace-with-a-strong-db-password
FRONTEND_URL=https://pdfchat.example.com
METRICS_TOKEN=replace-with-a-scrape-token
```

2. Start the stack:

```bash
docker compose up -d --build
```

This launches:

| Service | Port | Notes |
| --- | --- | --- |
| `web` | 3000 | Next.js frontend; proxies `/api/*` to `api` |
| `api` | 8000 | FastAPI; runs Alembic migrations on startup |
| `db` | internal | PostgreSQL 16 + pgvector |
| `redis` | internal | Shared rate limiter + ingestion queue (`INGESTION_MODE=redis`) |

3. Verify:

```bash
curl -fsS http://localhost:8000/health
curl -fsS http://localhost:8000/metrics
```

The API uses the `pgvector/pgvector:pg16` image so `Vector` columns work out of the box. On first boot, Alembic upgrades the database to `head` (including the baseline, admin core, and platform-feature migrations).

### Health & observability

- `GET /health` — database, storage, AI mode, OCR availability.
- `GET /metrics` — Prometheus text exposition (request counts, durations, 5xx totals). Protect it with `METRICS_TOKEN`: send `Authorization: Bearer <token>` or `?token=<token>`.
- Every response includes `X-Request-ID`. Set `LOG_JSON=true` for structured JSON logs suitable for Loki/CloudWatch.
- Admin Console → **System** shows database/storage/embedding diagnostics and platform switches (maintenance mode, open registration, invite-only).

### Background ingestion

- Default `INGESTION_MODE=thread` runs jobs in a process thread pool (`INGESTION_WORKERS=2`).
- `INGESTION_MODE=redis` requires `REDIS_URL`; API instances push job ids to the Redis list `pdfchat:ingestion:queue` and an in-process worker consumes them. Password-protected PDFs are still unlocked directly in the API process.

### Email / SMTP

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `SMTP_TLS=true` (or configure them at runtime in Admin Console → AI & RAG → Providers). When SMTP is configured, password resets and verification links are emailed instead of returned in API responses.

### Reverse proxy / TLS

Terminate TLS at nginx/Caddy/Traefik in front of `web`, and optionally expose only `/api` to the API. In production:

- Set `COOKIE_SECURE=true`
- Set `CORS_ORIGINS` to the exact public origin
- Set `FRONTEND_URL` at the public https origin
- Set `TRUST_PROXY_HEADERS=true` only when a trusted reverse proxy sets `X-Forwarded-For`
- Optional Firebase Authentication scaffold: see `docs/FIREBASE_AUTH_SETUP.md`
- If the API is exposed directly, route `/api/*` to `http://api:8000/*` or configure `API_PROXY_TARGET`

### Backups

- PostgreSQL: `pg_dump -Fc pdfchat > backup.dump`
- Uploaded files: back up the `apidata` volume when using local storage, or use `STORAGE_BACKEND=s3` with versioned buckets.
- Runtime admin settings (including encrypted AI/SMTP secrets) live in `system_settings` in the database; `SECRET_KEY` is required to decrypt them, so store it securely.

### Optional AI providers

Set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY`, `EMBEDDING_MODEL`, and optionally `OCR_BASE_URL`/`OCR_API_KEY`/`OCR_MODEL`. The API works without any provider keys using local hash embeddings and extractive generation. Runtime changes in Admin Console take effect without a restart.

For optional neural local embeddings/reranker, install `sentence-transformers` in the API image and set `EMBEDDING_BACKEND=local_model` with `LOCAL_EMBEDDING_MODEL`, or `RERANKER_ENABLED=true` with `RERANKER_MODEL`.

## Manual / bare-metal

```bash
# API
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head   # run.py also migrates on startup
python run.py

# Web
cd ../frontend
npm ci
npm run build
npm start
```

Set environment variables in `backend/.env` and `frontend/.env.local` as needed.

## Tests

```bash
cd backend && .venv/bin/pytest
cd frontend && npx tsc --noEmit && npm run build
```

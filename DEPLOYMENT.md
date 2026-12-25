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

### NVIDIA NIM chat model (LLM)

The chat generator uses the OpenAI-compatible protocol, so NVIDIA NIM works with the standard `LLM_*` variables:

```dotenv
LLM_BASE_URL=https://integrate.api.nvidia.com/v1
LLM_API_KEY=nvapi-xxxxxxxxxxxxxxxx
LLM_MODEL=meta/llama-3.3-70b-instruct
```

Use the same key for embeddings and reranker if you want all three stages on NIM. Model IDs depend on the NIM version — list them from `GET <base>/v1/models` (for example `meta/llama-3.3-70b-instruct`, `nvidia/llama-3.1-nemotron-70b-instruct`). Run **Admin → AI & Plans → Test llm** after configuring; it makes a real minimal chat-completion call and reports latency or a redacted error. If the provider fails or streams partially, the API falls back to the local extractive answer instead of failing the chat.

Workflow reference:

```
Upload PDF -> parse/chunk -> embed chunks (NIM embeddings) -> vector DB (SQLite or Postgres/pgvector)
  -> query -> hybrid retrieve (dense + keyword RRF) -> optional NIM reranker
  -> NIM chat completion (streamed SSE, grounded prompt) -> cited response
```

### Redis for speed and reliability

Redis is optional but recommended for production or multiple API workers. The project uses it for:

- **Ingestion queue**: `INGESTION_MODE=redis` with `REDIS_URL` distributes indexing jobs via `pdfchat:ingestion:queue`; jobs are persisted and interrupted documents are re-queued on startup. Falls back to the thread pool automatically if Redis is unreachable.
- **Shared rate limiting**: sliding-window limits work across all API workers when `REDIS_URL` is set.
- **Provider query-embedding cache**: NIM embedding responses are cached in Redis (`pdfchat:embed:query:...`, 7-day TTL) keyed by model spec + query hash, so repeated queries across workers skip provider calls. The in-process LRU still works if Redis is down.

Local enablement:

```bash
redis-server --daemonize yes            # or: brew services start redis
export REDIS_URL=redis://127.0.0.1:6379/0
export INGESTION_MODE=redis
```

Docker Compose already sets `REDIS_URL` and `INGESTION_MODE=redis`.

### NVIDIA NIM embeddings and reranker

NIM exposes an OpenAI-compatible `/v1/embeddings` API, so the existing provider embedder can use it. Retrieval-tuned NIM models (for example `nvidia/nv-embedqa-e5-v5`, `nvidia/llama-nemotron-embed-1b-v2`) are asymmetric: documents must be embedded as `passage` and queries as `query`. Set `EMBEDDING_INPUT_TYPE=true` and, for models with a token limit, `EMBEDDING_TRUNCATE=END`:

```dotenv
EMBEDDING_BASE_URL=https://integrate.api.nvidia.com/v1
EMBEDDING_API_KEY=nvapi-xxxxxxxxxxxxxxxx
EMBEDDING_MODEL=nvidia/nv-embedqa-e5-v5
EMBEDDING_DIM=1024
EMBEDDING_INPUT_TYPE=true
EMBEDDING_TRUNCATE=END
CHUNK_TARGET_TOKENS=350
```

| Model | Native dim | Max input tokens | Notes |
| --- | --- | --- | --- |
| `nvidia/nv-embedqa-e5-v5` | 1024 | 512 | Set `CHUNK_TARGET_TOKENS<=350` or rely on `EMBEDDING_TRUNCATE=END` |
| `nvidia/llama-nemotron-embed-1b-v2` | 2048 | 8192 | Good fit for default 600-token chunks |
| `baai/bge-m3` | 1024 | 8192 | Multilingual |

Model IDs depend on the NIM version — list them from `GET <base>/v1/models`. Self-hosted NIM uses `EMBEDDING_BASE_URL=http://<host>:8000/v1` with any non-empty `EMBEDDING_API_KEY`.

Notes:
- `EMBEDDING_DIM` must match the model's native dimension. Larger model output than `EMBEDDING_DIM` is rejected instead of truncated; smaller output is zero-padded. On PostgreSQL the `document_chunks.embedding` column dimension is fixed at migration time.
- Changing the embedding model, dimension, input-type or truncate flags changes the provider `model_id` spec, so existing chunks become stale. Open **Admin Console → RAG Engine → Reindex stale documents** (`POST /api/v1/admin/embeddings/reindex-stale`) to re-queue them.
- To resize an existing PostgreSQL vector column after changing `EMBEDDING_DIM`, run:

  ```bash
  cd backend
  .venv/bin/python scripts/reembed_with_new_dimension.py --dimension 1024 --dry-run
  .venv/bin/python scripts/reembed_with_new_dimension.py --dimension 1024
  ```

  Then set `EMBEDDING_DIM=1024`, restart the API and click **Reindex stale documents**. SQLite needs no column migration.
- Use **Test embedding** (Admin → AI & Plans or RAG Engine) to make a real probe call; it reports the native dimension, latency and any mismatch.

Reranking uses the NIM `/v1/ranking` endpoint when `RERANKER_BACKEND=provider`:

```dotenv
RERANKER_ENABLED=true
RERANKER_BACKEND=provider
RERANKER_BASE_URL=https://integrate.api.nvidia.com/v1
RERANKER_API_KEY=nvapi-xxxxxxxxxxxxxxxx
RERANKER_MODEL=nvidia/llama-3.2-nv-rerankqa-1b-v2
```

Set `RERANKER_BASE_URL` to the NIM base (`.../v1`) and the API calls `<base>/v1/ranking`, or pass a full `/ranking` / `/reranking` URL. Reranker failures fall back to the fused order. The API key is stored encrypted if edited at runtime. Hosted NIM receives document text; review your provider data policy before use.

### Retrieval evaluation

`backend/scripts/eval_rag.py` scores retrieval against a golden JSONL dataset in a temporary SQLite database (no production data touched):

```bash
cd backend
.venv/bin/python scripts/eval_rag.py --docs ./fixtures/pdfs --dataset ./rag_eval.jsonl --k 5 --min-recall 0.8
```

Each JSONL line: `{"query": "...", "expected_document": "file.pdf", "expected_keywords": ["..."], "should_refuse": false}` (or `{"query": "...", "should_refuse": true}`). It prints Recall@k, MRR, nDCG@k and refusal accuracy, plus a per-query breakdown.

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

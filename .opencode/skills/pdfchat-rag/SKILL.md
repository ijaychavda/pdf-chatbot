---
name: PDFChat RAG Workflow
description: Work on, debug, or extend the PDFChat RAG pipeline — PDF upload/ingestion, chunking, NVIDIA NIM embeddings, SQLite/Postgres vector storage, hybrid retrieval, reranking, NIM chat generation, citations, Redis queue/cache, and offline RAG evaluation.
---

# PDFChat RAG workflow

Use this skill when changing or debugging retrieval, embeddings, ingestion, generation, NIM integration, or RAG tuning.

## Pipeline map

1. **Upload** (`backend/app/api/documents.py`) validates files, stores the blob, creates a `Document` + `IngestionJob`, then calls `ingestion_manager.enqueue()`.
2. **Queue** (`backend/app/services/ingestion.py`): `INGESTION_MODE=redis` uses Redis list `pdfchat:ingestion:queue` + worker; otherwise thread pool (or `inline`). Interrupted documents are re-queued by `recover_pending()` at startup.
3. **Parse + chunk** (`backend/app/services/parsers/`, `services/pdf_parser.py`): multi-page PDFs/DOCX/PPTX/XLSX/TXT/MD/CSV; chunk size 600 tokens, overlap 100, page/section/bbox metadata.
4. **Embed** (`backend/app/services/embeddings.py`): local hash embedder or OpenAI-compatible `ProviderEmbedder`. For NIM set `EMBEDDING_INPUT_TYPE=true` (`query`/`passage`), `EMBEDDING_TRUNCATE=END`, matching `EMBEDDING_DIM`. Query vectors use in-process LRU + optional Redis cache.
5. **Store**: `DocumentChunk` rows keep content, embedding, `embedding_model` spec (`provider:model:dim:qp-end`). Postgres uses pgvector; dimension mismatch fails loudly.
6. **Retrieve** (`backend/app/services/retrieval.py`): dense top-k + keyword/BM25 or Postgres FTS → RRF fusion + coverage/dual-retriever/table heuristics → optional MMR → optional reranker (`services/reranker.py`, NIM `/v1/ranking`) → evidence sufficiency gate.
7. **Generate** (`backend/app/services/rag.py`): strict refusal or provider LLM. System prompt requires context-only facts and `[n]` citations; neighbors are added within `RAG_CONTEXT_TOKEN_BUDGET`; streamed SSE tokens; on provider failure falls back to local extractive composer.
8. **Verify/evaluate**: Admin RAG Playground (`/admin/rag`), `backend/scripts/eval_rag.py` (Recall@k, MRR, nDCG@k, refusal accuracy).

## Rules while changing

- Keep feature flags/defaults working offline: Redis, reranker, multi-query and provider LLM must remain optional/fail-open.
- Never send real secrets to logs; use existing redaction helpers. Store secrets only through env or encrypted runtime settings.
- If you change embedding model/dimension/input-type/truncate, bump/stale documents must be reindexed via `POST /api/v1/admin/embeddings/reindex-stale` or `scripts/reembed_with_new_dimension.py` for Postgres.
- Use MCP `context7` for Redis/OpenAI/NIM/FastAPI library docs before changing integration code.
- For large retrieval/generation changes, verify against a mocked NIM-compatible server or the local deterministic mode plus `scripts/eval_rag.py`.

## Quick checks

```bash
cd backend
.venv/bin/python -m pytest -q -p no:cacheprovider --disable-warnings
.venv/bin/python scripts/eval_rag.py --docs <dir> --dataset <jsonl> --k 5
cd ../frontend && npx tsc --noEmit --incremental false && npm run build
```

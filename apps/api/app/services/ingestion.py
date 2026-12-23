from __future__ import annotations

import logging
import threading
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import delete, select

from app.core.config import get_settings
from app.core.db import session_scope
from app.core.storage import get_storage
from app.models import Document, DocumentChunk, IngestionJob, utcnow
from app.services.document_insights import build_insights
from app.services.embeddings import get_embedder
from app.services.limits import increment_usage
from app.services.parsers import parse_file
from app.services.pdf_parser import (
    PdfError,
    PdfInvalidPassword,
    PdfOcrRequired,
    PdfParseError,
    PdfPasswordRequired,
    chunk_document,
)

logger = logging.getLogger(__name__)

PROCESSING_STATUSES = ("queued", "parsing", "ocr", "indexing")


class JobCanceled(Exception):
    pass


def _notify_document_event(user_id: str, event: str, payload: dict) -> None:
    try:
        from app.core.db import SessionLocal
        from app.services.webhooks import dispatch_event

        db = SessionLocal()
        try:
            dispatch_event(db, user_id=user_id, event=event, payload=payload)
            db.commit()
        finally:
            db.close()
    except Exception:
        logger.debug("Document event dispatch skipped", exc_info=True)


def _embedding_text(title: str, section: str | None, page: int, content: str) -> str:
    return f"[Document: {title} | Section: {section or 'General'} | Page: {page}]\n{content}"


class IngestionManager:
    def __init__(self) -> None:
        self._executor: ThreadPoolExecutor | None = None
        self._lock = threading.Lock()

    def _get_executor(self) -> ThreadPoolExecutor:
        with self._lock:
            if self._executor is None:
                self._executor = ThreadPoolExecutor(
                    max_workers=max(1, get_settings().ingestion_workers),
                    thread_name_prefix="pdf-ingest",
                )
            return self._executor

    def enqueue(
        self,
        document_id: str,
        *,
        password: str | None = None,
        sync: bool = False,
        wait: bool = False,
    ) -> str | None:
        """Create a persisted job and schedule it. Password is kept in memory only.

        ``sync`` runs the job inline. ``wait`` still uses the worker pool but blocks the
        caller until the job finishes — used by unlock so a wrong password can be
        reported in the same request regardless of the active ingestion mode.
        """
        settings = get_settings()
        with session_scope() as db:
            doc = db.get(Document, document_id)
            if doc is None:
                return None
            job = IngestionJob(
                document_id=doc.id,
                user_id=doc.user_id,
                stage="queued",
                status="queued",
                progress_pct=0,
            )
            db.add(job)
            doc.status = "queued"
            doc.progress_pct = 0
            doc.stage_message = "Queued for indexing"
            doc.error_message = None
            if password:
                doc.requires_password = False
            db.flush()
            job_id = job.id
            db.commit()

        if sync or settings.ingestion_mode.lower() == "inline":
            self._run_job(job_id, password)
        else:
            future = self._get_executor().submit(self._run_job, job_id, password)
            if wait:
                future.result()
        return job_id

    def recover_pending(self) -> int:
        """Re-enqueue documents that were mid-flight when the process stopped."""
        count = 0
        with session_scope() as db:
            docs = db.scalars(
                select(Document).where(Document.status.in_(PROCESSING_STATUSES))
            ).all()
            ids = [d.id for d in docs]
        for document_id in ids:
            self.enqueue(document_id)
            count += 1
        return count

    def shutdown(self) -> None:
        with self._lock:
            if self._executor is not None:
                self._executor.shutdown(wait=False, cancel_futures=True)
                self._executor = None

    def _run_job(self, job_id: str, password: str | None) -> None:
        with session_scope() as db:
            job = db.get(IngestionJob, job_id)
            doc = db.get(Document, job.document_id) if job else None
            if not job or not doc or doc.status == "deleted":
                return
            db.refresh(job)
            if job.status == "canceled":
                return
            job.status = "running"
            job.stage = "parsing"
            job.attempts += 1
            job.started_at = utcnow()
            doc.status = "parsing"
            doc.progress_pct = 5
            doc.stage_message = "Reading document structure"
            doc.error_message = None
            db.commit()

            document_id = doc.id
            user_id = doc.user_id
            title = doc.title
            storage_key = doc.storage_key
            try:
                data = get_storage().read(storage_key)

                def progress(stage: str, pct: int) -> None:
                    labels = {
                        "parsing": "Extracting text, headings & tables",
                        "ocr": "Running OCR on scanned pages",
                        "indexing": "Generating embeddings",
                    }
                    db.refresh(job)
                    if job.status == "canceled":
                        raise JobCanceled()
                    job.stage = stage
                    job.progress_pct = pct
                    doc.status = stage
                    doc.progress_pct = pct
                    doc.stage_message = labels.get(stage, stage.title())
                    db.commit()

                parsed = parse_file(
                    data, filename=doc.original_name, password=password, progress_callback=progress
                )
                if password:
                    doc.requires_password = False
                    doc.error_message = None

                job.stage = "indexing"
                job.progress_pct = 58
                doc.status = "indexing"
                doc.progress_pct = 58
                doc.stage_message = "Chunking document"
                doc.page_count = parsed.page_count
                doc.is_scanned = parsed.is_scanned
                doc.ocr_pages = parsed.ocr_pages
                db.commit()

                chunks = chunk_document(parsed)
                if not chunks:
                    raise PdfParseError("No readable text could be extracted from this document.")
                insights = build_insights(chunks, title=title)
                doc.summary_text = insights["summary_text"]
                doc.insights_json = insights["insights_json"]
                doc.starter_questions = insights["starter_questions"]

                embedder = get_embedder()
                texts = [
                    _embedding_text(title, chunk.section_title, chunk.page_number, chunk.content)
                    for chunk in chunks
                ]
                vectors: list[list[float]] = []
                batch_size = 32
                for start in range(0, len(texts), batch_size):
                    vectors.extend(embedder.embed_documents(texts[start : start + batch_size]))
                    done = min(len(texts), start + batch_size)
                    pct = 60 + int(done / max(1, len(texts)) * 32)
                    db.refresh(job)
                    if job.status == "canceled":
                        raise JobCanceled()
                    job.progress_pct = pct
                    doc.progress_pct = pct
                    doc.stage_message = f"Embedding passages {done}/{len(texts)}"
                    db.commit()

                # Replace chunks only after parsing + embedding succeeded.
                db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
                db.flush()
                for chunk, vector in zip(chunks, vectors):
                    db.add(
                        DocumentChunk(
                            document_id=document_id,
                            user_id=user_id,
                            chunk_index=chunk.chunk_index,
                            page_number=chunk.page_number,
                            section_title=chunk.section_title,
                            content=chunk.content,
                            token_count=chunk.token_count,
                            bbox_json=chunk.bbox_json,
                            embedding=vector,
                            embedding_model=embedder.model_id,
                        )
                    )
                db.refresh(job)
                if job.status == "canceled":
                    raise JobCanceled()
                now = utcnow()
                doc.chunk_count = len(chunks)
                doc.embedding_model = embedder.model_id
                doc.status = "ready"
                doc.progress_pct = 100
                doc.stage_message = "Ready to chat"
                doc.error_message = None
                doc.requires_password = False
                doc.updated_at = now
                job.stage = "ready"
                job.status = "succeeded"
                job.progress_pct = 100
                job.finished_at = now
                job.error_log = None
                increment_usage(db, user_id, ocr_pages=int(parsed.ocr_pages or 0))
                db.commit()
                _notify_document_event(
                    user_id,
                    "document.ready",
                    {"document_id": document_id, "title": title, "status": "ready", "chunk_count": len(chunks)},
                )
            except JobCanceled:
                now = utcnow()
                doc.status = "failed"
                doc.stage_message = "Canceled"
                doc.error_message = "Indexing was canceled by an administrator."
                doc.updated_at = now
                job.status = "canceled"
                job.stage = "canceled"
                job.finished_at = now
                job.error_log = "Canceled by administrator"
                db.commit()
            except PdfPasswordRequired as exc:
                self._fail(db, doc, job, str(exc), requires_password=True)
            except PdfInvalidPassword as exc:
                self._fail(db, doc, job, str(exc), requires_password=True)
            except PdfOcrRequired as exc:
                self._fail(db, doc, job, str(exc), requires_password=bool(doc.requires_password))
            except PdfError as exc:
                self._fail(db, doc, job, str(exc), requires_password=bool(doc.requires_password))
            except Exception:
                logger.exception("Unexpected ingestion failure for document %s", document_id)
                self._fail(
                    db,
                    doc,
                    job,
                    "Indexing failed unexpectedly. Please retry. If the problem persists, try re-uploading the PDF.",
                    requires_password=bool(doc.requires_password),
                )

    @staticmethod
    def _fail(db, doc: Document, job: IngestionJob, message: str, *, requires_password: bool) -> None:
        now = utcnow()
        doc.status = "failed"
        doc.stage_message = "Password required" if requires_password else "Indexing failed"
        doc.error_message = message
        doc.requires_password = requires_password
        doc.updated_at = now
        job.status = "failed"
        job.stage = "failed"
        job.finished_at = now
        job.error_log = message
        if job.progress_pct is not None and job.progress_pct < 10:
            job.progress_pct = 0
        db.commit()
        try:
            from app.services.email import send_ingestion_failure_email

            send_ingestion_failure_email(user_email=None, document_title=doc.title, error=message)
        except Exception:
            logger.debug("Failure email skipped", exc_info=True)
        _notify_document_event(
            doc.user_id,
            "document.failed",
            {"document_id": doc.id, "title": doc.title, "status": "failed", "error": message},
        )


ingestion_manager = IngestionManager()

from __future__ import annotations

import hashlib
import re
import time
from collections.abc import Iterator
from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import enforce_rate_limit, get_current_user
from app.core.config import get_settings
from app.core.db import SessionLocal, get_db
from app.core.sse import SSE_HEADERS, sse_comment, sse_line
from app.core.storage import get_storage
from app.models import Collection, Document, User, utcnow
from app.schemas import DocumentUpdateRequest, UnlockDocumentRequest
from app.serializers import PROCESSING_STATUSES, document_out, storage_used_bytes
from app.services.ingestion import ingestion_manager
from app.services.pdf_parser import PdfError, inspect_pdf

router = APIRouter(prefix="/documents", tags=["documents"])

_ALLOWED_MIME = {"", "application/pdf", "application/x-pdf", "application/octet-stream"}


def _safe_filename(raw: str | None) -> str:
    name = (raw or "").replace("\\", "/").split("/")[-1]
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip().strip(".")
    if not name:
        name = "document.pdf"
    if len(name) > 280:
        stem, dot, ext = name.rpartition(".")
        name = (stem[:270] + dot + ext[:10]) if dot else name[:280]
    return name


def _title_from_filename(filename: str) -> str:
    stem = filename.rsplit(".", 1)[0] if "." in filename else filename
    stem = re.sub(r"[_]+", " ", stem)
    stem = re.sub(r"\s+", " ", stem).strip(" -–—")
    if not stem:
        return "Untitled PDF"
    return stem[:300]


def _get_doc(db: Session, user_id: str, document_id: str) -> Document:
    doc = db.get(Document, document_id)
    if doc is None or doc.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return doc


def _collection_names(db: Session, user_id: str) -> dict[str, str]:
    rows = db.execute(select(Collection.id, Collection.name).where(Collection.user_id == user_id)).all()
    return {row[0]: row[1] for row in rows}


def _serialize(db: Session, doc: Document, names: dict[str, str] | None = None) -> dict[str, Any]:
    if names is None:
        names = _collection_names(db, doc.user_id)
    return document_out(doc, collection_name=names.get(doc.collection_id) if doc.collection_id else None)


def _clean_tags(tags: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in tags:
        tag = " ".join(str(raw).replace(",", " ").split()).strip()[:32]
        if not tag:
            continue
        key = tag.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(tag)
        if len(cleaned) >= 20:
            break
    return cleaned


@router.post("/upload", status_code=status.HTTP_201_CREATED)
def upload_documents(
    request: Request,
    files: list[UploadFile] = File(...),
    collection_id: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    settings = get_settings()
    enforce_rate_limit(request, "docs:upload", 120, 3600, suffix=user.id)
    if not files:
        raise HTTPException(status_code=400, detail="Choose at least one PDF to upload.")
    if len(files) > settings.max_files_per_batch:
        raise HTTPException(
            status_code=400,
            detail=f"You can upload up to {settings.max_files_per_batch} PDFs at a time.",
        )
    target_collection = (collection_id or "").strip() or None
    if target_collection:
        collection = db.get(Collection, target_collection)
        if collection is None or collection.user_id != user.id:
            raise HTTPException(status_code=404, detail="Collection not found.")

    storage = get_storage()
    names = _collection_names(db, user.id)
    used = storage_used_bytes(db, user.id)
    items: list[dict[str, Any]] = []
    limit_mb = settings.max_file_mb
    quota_mb = max(1, round(user.storage_quota_b / (1024 * 1024)))

    for upload in files:
        original_raw = upload.filename or "document.pdf"
        filename = _safe_filename(original_raw)
        item: dict[str, Any] = {
            "filename": filename,
            "document": None,
            "duplicate": False,
            "error": None,
            "error_code": None,
        }
        try:
            data = upload.file.read(settings.max_file_bytes + 1)
        finally:
            try:
                upload.file.close()
            except Exception:
                pass

        def fail(code: str, message: str) -> None:
            item["error"] = message
            item["error_code"] = code
            items.append(item)

        if not data:
            fail("EMPTY_FILE", "This file is empty.")
            continue
        if len(data) > settings.max_file_bytes:
            fail("FILE_TOO_LARGE", f"“{filename}” is larger than the {limit_mb} MB per-file limit.")
            continue
        content_type = (upload.content_type or "").split(";")[0].strip().lower()
        if content_type not in _ALLOWED_MIME:
            fail("INVALID_TYPE", "Only PDF files are supported.")
            continue
        if b"%PDF-" not in data[:1024]:
            fail("INVALID_PDF", "This file isn't a valid PDF (missing the %PDF header).")
            continue
        try:
            meta = inspect_pdf(data)
        except PdfError as exc:
            fail("INVALID_PDF", str(exc))
            continue
        page_count = int(meta.get("page_count") or 0)
        requires_password = bool(meta.get("requires_password"))
        if page_count == 0 and not requires_password:
            fail("INVALID_PDF", "This PDF has no pages.")
            continue
        if page_count > settings.max_pages:
            fail(
                "PAGE_LIMIT",
                f"“{filename}” has {page_count} pages, above the {settings.max_pages}-page limit.",
            )
            continue
        if page_count > 1:
            fail(
                "PAGE_LIMIT",
                f"“{filename}” has {page_count} pages. Please upload single-page PDFs only.",
            )
            continue

        sha = hashlib.sha256(data).hexdigest()
        existing = db.scalar(select(Document).where(Document.user_id == user.id, Document.sha256_hash == sha))
        if existing is not None:
            item["duplicate"] = True
            item["document"] = _serialize(db, existing, names)
            items.append(item)
            continue
        if used + len(data) > user.storage_quota_b:
            fail(
                "QUOTA_EXCEEDED",
                f"Uploading “{filename}” would exceed your {quota_mb} MB storage quota. Delete some PDFs or upgrade your plan.",
            )
            continue

        doc: Document | None = None
        key = ""
        try:
            meta_title = str(meta.get("title") or "").strip()
            doc = Document(
                user_id=user.id,
                collection_id=target_collection,
                title=(meta_title or _title_from_filename(filename))[:300],
                original_name=filename,
                storage_key="pending",
                sha256_hash=sha,
                size_bytes=len(data),
                page_count=page_count or None,
                tags=[],
            )
            db.add(doc)
            db.flush()
            key = f"{user.id}/{doc.id}.pdf"
            doc.storage_key = key
            storage.save(key, data)
            if requires_password:
                doc.requires_password = True
                doc.status = "failed"
                doc.progress_pct = 0
                doc.stage_message = "Password required"
                doc.error_message = "This PDF is password-protected. Enter the password to unlock it."
                db.commit()
                db.refresh(doc)
                item["error_code"] = "PASSWORD_REQUIRED"
                item["document"] = _serialize(db, doc, names)
                items.append(item)
                continue
            db.commit()
        except Exception:
            db.rollback()
            if key:
                try:
                    storage.delete(key)
                except Exception:
                    pass
            fail("STORAGE_ERROR", "Could not save this file. Please try again.")
            continue

        used += len(data)
        ingestion_manager.enqueue(doc.id)
        db.expire_all()
        fresh = db.get(Document, doc.id)
        item["document"] = _serialize(db, fresh or doc, names)
        items.append(item)

    duplicated = sum(1 for i in items if i["duplicate"])
    failed = sum(1 for i in items if i["error"])
    uploaded = len(items) - duplicated - failed
    return {"items": items, "uploaded": uploaded, "duplicates": duplicated, "failed": failed}


@router.get("")
def list_documents(
    search: str | None = Query(default=None, max_length=200),
    status_filter: str | None = Query(default=None, alias="status"),
    collection_id: str | None = Query(default=None),
    tag: str | None = Query(default=None, max_length=64),
    sort: str = Query(default="newest"),
    limit: int = Query(default=60, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    stmt = select(Document).where(Document.user_id == user.id)
    if search and search.strip():
        needle = f"%{search.strip()}%"
        stmt = stmt.where(Document.title.ilike(needle) | Document.original_name.ilike(needle))
    if status_filter and status_filter not in {"all", ""}:
        if status_filter == "processing":
            stmt = stmt.where(Document.status.in_(PROCESSING_STATUSES))
        elif status_filter in {"ready", "failed"} | set(PROCESSING_STATUSES):
            stmt = stmt.where(Document.status == status_filter)
    if collection_id and collection_id != "all":
        if collection_id == "none":
            stmt = stmt.where(Document.collection_id.is_(None))
        else:
            stmt = stmt.where(Document.collection_id == collection_id)

    docs = list(db.scalars(stmt).all())
    if tag and tag.strip():
        needle_tag = tag.strip().lower()
        docs = [d for d in docs if any(t.lower() == needle_tag for t in (d.tags or []))]

    if sort == "oldest":
        docs.sort(key=lambda d: d.created_at)
    elif sort == "name":
        docs.sort(key=lambda d: d.title.lower())
    elif sort == "size":
        docs.sort(key=lambda d: d.size_bytes, reverse=True)
    elif sort == "pages":
        docs.sort(key=lambda d: (d.page_count is not None, d.page_count or 0), reverse=True)
    else:
        docs.sort(key=lambda d: d.created_at, reverse=True)

    total = len(docs)
    names = _collection_names(db, user.id)
    page_items = docs[offset : offset + limit]
    return {
        "items": [_serialize(db, d, names) for d in page_items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def _events_snapshot(user_id: str) -> dict[str, tuple[Any, ...]]:
    db = SessionLocal()
    try:
        docs = db.scalars(
            select(Document)
            .where(Document.user_id == user_id)
            .order_by(Document.updated_at.desc())
            .limit(300)
        ).all()
        return {
            d.id: (
                d.status,
                d.progress_pct,
                d.stage_message,
                d.error_message,
                d.page_count,
                d.chunk_count,
                d.title,
                d.collection_id,
                d.requires_password,
                d.updated_at.isoformat() if d.updated_at else None,
            )
            for d in docs
        }
    finally:
        db.close()


@router.get("/events")
def document_events(user: User = Depends(get_current_user)) -> StreamingResponse:
    """Server-Sent Events stream of document status changes for the signed-in user.

    Implemented by polling the user's documents on a short interval so it works identically with
    in-process workers, multiple API replicas, and both SQLite and PostgreSQL.
    """

    def event_stream() -> Iterator[str]:
        started = time.monotonic()
        last = _events_snapshot(user.id)
        yield sse_line("ready", {"ok": True})
        last_beat = time.monotonic()
        while time.monotonic() - started < 1800:
            time.sleep(0.6)
            current = _events_snapshot(user.id)
            now = time.monotonic()
            changed = False
            for doc_id, state in current.items():
                if last.get(doc_id) == state:
                    continue
                changed = True
                db = SessionLocal()
                try:
                    doc = db.get(Document, doc_id)
                    if doc is not None and doc.user_id == user.id:
                        yield sse_line("document", document_out(doc))
                finally:
                    db.close()
            for doc_id in [k for k in last if k not in current]:
                changed = True
                yield sse_line("document_deleted", {"id": doc_id})
            last = current
            if changed:
                last_beat = now
            elif now - last_beat >= 12:
                yield sse_comment("keepalive")
                last_beat = now

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={**SSE_HEADERS, "Connection": "keep-alive"},
    )


@router.get("/{document_id}")
def get_document(
    document_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict[str, Any]:
    doc = _get_doc(db, user.id, document_id)
    return {"document": _serialize(db, doc)}


@router.get("/{document_id}/file")
def download_document(
    document_id: str,
    download: bool = Query(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StreamingResponse:
    doc = _get_doc(db, user.id, document_id)
    storage = get_storage()
    try:
        exists = storage.exists(doc.storage_key)
    except Exception:
        exists = False
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The stored PDF file could not be found. Try re-uploading it.",
        )
    handle = storage.open(doc.storage_key)

    def iter_file() -> Iterator[bytes]:
        try:
            while True:
                chunk = handle.read(64 * 1024)
                if not chunk:
                    break
                yield chunk
        finally:
            try:
                handle.close()
            except Exception:
                pass

    ascii_name = re.sub(r"[^A-Za-z0-9._ -]", "_", doc.original_name) or "document.pdf"
    disposition = "attachment" if download else "inline"
    headers = {
        "Content-Disposition": f"{disposition}; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(doc.original_name)}",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
    }
    return StreamingResponse(iter_file(), media_type="application/pdf", headers=headers)


@router.patch("/{document_id}")
def update_document(
    document_id: str,
    payload: DocumentUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    doc = _get_doc(db, user.id, document_id)
    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        title = " ".join(payload.title.split())
        if not title:
            raise HTTPException(status_code=422, detail="Title cannot be empty.")
        doc.title = title[:300]
    if "collection_id" in fields:
        new_collection = (payload.collection_id or "").strip() or None
        if new_collection:
            collection = db.get(Collection, new_collection)
            if collection is None or collection.user_id != user.id:
                raise HTTPException(status_code=404, detail="Collection not found.")
        doc.collection_id = new_collection
    if "tags" in fields and payload.tags is not None:
        doc.tags = _clean_tags(payload.tags)
    doc.updated_at = utcnow()
    db.commit()
    db.refresh(doc)
    return {"document": _serialize(db, doc)}


@router.post("/{document_id}/unlock")
def unlock_document(
    document_id: str,
    payload: UnlockDocumentRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    enforce_rate_limit(request, "docs:unlock", 30, 900, suffix=user.id)
    doc = _get_doc(db, user.id, document_id)
    if doc.status in PROCESSING_STATUSES:
        raise HTTPException(status_code=409, detail="This PDF is already being indexed.")
    if not doc.requires_password:
        raise HTTPException(status_code=400, detail="This PDF isn't locked and doesn't need a password.")
    # Wait for the attempt so a wrong password is reported immediately (not via polling).
    ingestion_manager.enqueue(doc.id, password=payload.password, wait=True)
    db.expire_all()
    fresh = db.get(Document, doc.id)
    if fresh is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    if fresh.requires_password and fresh.status == "failed":
        message = fresh.error_message or "That password didn't unlock the PDF. Please try again."
        if "password" in message.lower():
            raise HTTPException(status_code=400, detail="That password didn't unlock the PDF. Please try again.")
    return {"document": _serialize(db, fresh)}


@router.post("/{document_id}/reindex")
def reindex_document(
    document_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    enforce_rate_limit(request, "docs:reindex", 60, 3600, suffix=user.id)
    doc = _get_doc(db, user.id, document_id)
    if doc.status in PROCESSING_STATUSES:
        raise HTTPException(status_code=409, detail="This PDF is already being indexed.")
    if doc.requires_password:
        raise HTTPException(status_code=409, detail="Unlock this PDF with its password before re-indexing.")
    try:
        exists = get_storage().exists(doc.storage_key)
    except Exception:
        exists = False
    if not exists:
        raise HTTPException(status_code=409, detail="The stored PDF file is missing. Upload the PDF again.")
    ingestion_manager.enqueue(doc.id)
    db.expire_all()
    fresh = db.get(Document, doc.id) or doc
    return {"document": _serialize(db, fresh)}


@router.delete("/{document_id}")
def delete_document(
    document_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict[str, Any]:
    doc = _get_doc(db, user.id, document_id)
    storage_key = doc.storage_key
    db.delete(doc)
    db.commit()
    try:
        get_storage().delete(storage_key)
    except Exception:
        pass
    return {"ok": True}

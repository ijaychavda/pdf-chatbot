from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.api.conversations import _conversation_cards
from app.api.deps import get_current_user
from app.core.db import get_db
from app.models import Collection, Conversation, Document, SavedNote, User
from app.serializers import PROCESSING_STATUSES, collection_out, document_out
from app.services.limits import resolve_user_limits

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def dashboard_summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict[str, Any]:
    docs = list(db.scalars(select(Document).where(Document.user_id == user.id)).all())
    docs_sorted = sorted(docs, key=lambda d: d.created_at, reverse=True)
    ready = [d for d in docs if d.status == "ready"]
    processing = [d for d in docs_sorted if d.status in PROCESSING_STATUSES]
    failed = [d for d in docs if d.status == "failed"]

    names = {c.id: c.name for c in db.scalars(select(Collection).where(Collection.user_id == user.id)).all()}

    conv_total = int(
        db.scalar(
            select(func.count(Conversation.id)).where(
                Conversation.user_id == user.id, Conversation.is_archived.is_(False)
            )
        )
        or 0
    )
    recent_convs = list(
        db.scalars(
            select(Conversation)
            .where(Conversation.user_id == user.id, Conversation.is_archived.is_(False))
            .order_by(Conversation.last_msg_at.desc())
            .limit(5)
        ).all()
    )
    saved_total = int(
        db.scalar(select(func.count(SavedNote.id)).where(SavedNote.user_id == user.id)) or 0
    )

    ready_expr = Document.status == "ready"
    collection_rows = db.execute(
        select(
            Collection,
            func.count(Document.id),
            func.coalesce(func.sum(case((ready_expr, 1), else_=0)), 0),
            func.coalesce(func.sum(case((ready_expr, Document.page_count), else_=0)), 0),
        )
        .outerjoin(Document, Document.collection_id == Collection.id)
        .where(Collection.user_id == user.id)
        .group_by(Collection.id)
        .order_by(Collection.created_at.asc())
    ).all()

    storage_used = sum(d.size_bytes for d in docs)
    storage_quota = resolve_user_limits(db, user)["storage_quota_bytes"]
    pages_indexed = sum((d.page_count or 0) for d in ready)
    chunks_total = sum((d.chunk_count or 0) for d in ready)

    return {
        "kpis": {
            "documents_total": len(docs),
            "documents_ready": len(ready),
            "documents_processing": len(processing),
            "documents_failed": len(failed),
            "pages_indexed": pages_indexed,
            "chunks_total": chunks_total,
            "conversations_total": conv_total,
            "saved_total": saved_total,
            "storage_used_bytes": storage_used,
            "storage_quota_bytes": storage_quota,
            "ocr_documents": sum(1 for d in ready if d.is_scanned or (d.ocr_pages or 0) > 0),
        },
        "recent_documents": [
            document_out(d, collection_name=names.get(d.collection_id) if d.collection_id else None)
            for d in docs_sorted[:6]
        ],
        "processing_documents": [
            document_out(d, collection_name=names.get(d.collection_id) if d.collection_id else None)
            for d in processing
        ],
        "recent_conversations": _conversation_cards(db, user.id, recent_convs),
        "collections": [
            collection_out(c, document_count=doc_count, ready_count=ready_count, page_count=pages)
            for c, doc_count, ready_count, pages in collection_rows
        ],
        "onboarding": {
            "has_documents": len(docs) > 0,
            "has_ready_documents": len(ready) > 0,
            "has_collections": len(collection_rows) > 0,
            "has_conversations": conv_total > 0,
        },
    }

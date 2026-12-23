from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import Text, cast, func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.db import get_db
from app.core.sql_utils import json_array_contains
from app.models import Conversation, Document, Message, SavedNote, User, utcnow
from app.schemas import SavedNoteCreate, SavedNoteUpdate
from app.serializers import saved_out
from app.services.rag import derive_title

router = APIRouter(prefix="/saved", tags=["saved"])


def _get_note(db: Session, user_id: str, note_id: str) -> SavedNote:
    note = db.get(SavedNote, note_id)
    if note is None or note.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved answer not found.")
    return note


def _available_docs(db: Session, user_id: str) -> set[str]:
    return set(db.scalars(select(Document.id).where(Document.user_id == user_id)).all())


def _note_tags(tags: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in tags:
        tag = " ".join(str(raw).replace(",", " ").split()).strip()[:32]
        if tag and tag.lower() not in seen:
            seen.add(tag.lower())
            cleaned.append(tag)
        if len(cleaned) >= 12:
            break
    return cleaned


@router.get("")
def list_saved(
    search: str | None = Query(default=None, max_length=200),
    tag: str | None = Query(default=None, max_length=64),
    document_id: str | None = Query(default=None),
    limit: int = Query(default=60, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    all_tags: list[str] = []
    seen_tags: set[str] = set()
    tag_rows = db.scalars(select(SavedNote.tags).where(SavedNote.user_id == user.id)).all()
    for row_tags in tag_rows:
        for t in row_tags or []:
            if t.lower() not in seen_tags:
                seen_tags.add(t.lower())
                all_tags.append(t)

    dialect = db.get_bind().dialect.name
    stmt = select(SavedNote).where(SavedNote.user_id == user.id)
    if search and search.strip():
        needle = f"%{search.strip()}%"
        stmt = stmt.where(
            SavedNote.title.ilike(needle)
            | SavedNote.content.ilike(needle)
            | cast(SavedNote.citations_json, Text).ilike(needle)
        )
    if tag and tag.strip():
        stmt = stmt.where(json_array_contains(SavedNote.tags, tag.strip(), dialect_name=dialect))
    if document_id:
        stmt = stmt.where(cast(SavedNote.citations_json, Text).ilike(f'%"{document_id}"%'))

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    notes = list(
        db.scalars(
            stmt.order_by(SavedNote.created_at.desc(), SavedNote.id.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    available = _available_docs(db, user.id)
    items = [saved_out(n, available_doc_ids=available) for n in notes]
    return {"items": items, "total": total, "limit": limit, "offset": offset, "tags": all_tags}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_saved(
    payload: SavedNoteCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict[str, Any]:
    available = _available_docs(db, user.id)
    if payload.message_id:
        message = db.get(Message, payload.message_id)
        if message is None or message.user_id != user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")
        existing = db.scalar(
            select(SavedNote).where(SavedNote.user_id == user.id, SavedNote.message_id == message.id)
        )
        if existing is not None:
            return {"note": saved_out(existing, available_doc_ids=available), "duplicate": True}
        conversation = db.get(Conversation, message.conversation_id)
        content = (payload.content or message.content or "").strip()
        title = " ".join((payload.title or "").split()) or (
            conversation.title if conversation is not None else derive_title(content)
        )
        citations = [
            {
                "num": c.citation_num,
                "citation_num": c.citation_num,
                "chunk_id": c.chunk_id,
                "document_id": c.document_id,
                "document_name": c.document_name,
                "page": c.page_number,
                "page_number": c.page_number,
                "section": c.section_title,
                "snippet": c.snippet,
                "score": c.score,
            }
            for c in message.citations
        ]
        note = SavedNote(
            user_id=user.id,
            message_id=message.id,
            conversation_id=message.conversation_id,
            title=title[:240],
            content=content,
            citations_json=citations,
            tags=_note_tags(payload.tags),
        )
    else:
        content = (payload.content or "").strip()
        if not content:
            raise HTTPException(status_code=400, detail="There is nothing to save yet.")
        title = " ".join((payload.title or "").split()) or derive_title(content.splitlines()[0] if content else "")
        note = SavedNote(
            user_id=user.id,
            message_id=None,
            conversation_id=None,
            title=title[:240],
            content=content,
            citations_json=payload.citations or [],
            tags=_note_tags(payload.tags),
        )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"note": saved_out(note, available_doc_ids=available), "duplicate": False}


@router.patch("/{note_id}")
def update_saved(
    note_id: str,
    payload: SavedNoteUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    note = _get_note(db, user.id, note_id)
    fields = payload.model_fields_set
    if "title" in fields:
        title = " ".join((payload.title or "").split())
        note.title = title[:240] or "Saved answer"
    if "tags" in fields and payload.tags is not None:
        note.tags = _note_tags(payload.tags)
    note.updated_at = utcnow()
    db.commit()
    db.refresh(note)
    return {"note": saved_out(note, available_doc_ids=_available_docs(db, user.id))}


@router.delete("/{note_id}")
def delete_saved(
    note_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict[str, Any]:
    note = _get_note(db, user.id, note_id)
    db.delete(note)
    db.commit()
    return {"ok": True}

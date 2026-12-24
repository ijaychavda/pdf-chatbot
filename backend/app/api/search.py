from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Text, cast, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.db import get_db
from app.core.sql_utils import like_pattern
from app.models import (
    Conversation,
    Document,
    DocumentChunk,
    Message,
    QuizAttempt,
    SavedNote,
    User,
)
from app.serializers import iso
from app.services.access import accessible_documents_clause

router = APIRouter(prefix="/search", tags=["search"])


def _snippet(text: str, query: str, radius: int = 140) -> str:
    plain = " ".join((text or "").split())
    if not plain:
        return ""
    idx = plain.lower().find(query.lower())
    if idx < 0:
        return plain[: radius * 2] + ("…" if len(plain) > radius * 2 else "")
    start = max(0, idx - radius)
    end = min(len(plain), idx + len(query) + radius)
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(plain) else ""
    return f"{prefix}{plain[start:end]}{suffix}"


@router.get("")
def global_search(
    q: str = Query(min_length=1, max_length=200),
    scope: Literal["all", "docs", "chats", "notes", "quizzes"] = Query(default="all"),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    needle = like_pattern(q.strip())
    query_text = q.strip()
    items: list[dict[str, Any]] = []

    if scope in {"all", "docs"}:
        rows = db.execute(
            select(DocumentChunk, Document)
            .join(Document, Document.id == DocumentChunk.document_id)
            .where(
                accessible_documents_clause(user.id),
                DocumentChunk.content.ilike(needle, escape="\\"),
            )
            .order_by(Document.updated_at.desc())
            .limit(limit)
        ).all()
        for chunk, doc in rows:
            items.append(
                {
                    "kind": "doc",
                    "id": chunk.id,
                    "title": doc.title,
                    "subtitle": f"Page {chunk.page_number}" + (f" · {chunk.section_title}" if chunk.section_title else ""),
                    "snippet": _snippet(chunk.content, query_text),
                    "document_id": doc.id,
                    "page_number": chunk.page_number,
                    "section": chunk.section_title,
                    "created_at": iso(doc.updated_at),
                    "jump_url": f"/library?doc={doc.id}&page={chunk.page_number}",
                }
            )

    if scope in {"all", "chats"}:
        rows = db.execute(
            select(Message, Conversation)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(
                Message.user_id == user.id,
                Conversation.user_id == user.id,
                Message.content.ilike(needle, escape="\\"),
            )
            .order_by(Message.created_at.desc())
            .limit(limit)
        ).all()
        for message, conv in rows:
            items.append(
                {
                    "kind": "chat",
                    "id": message.id,
                    "title": conv.title,
                    "subtitle": f"{'You' if message.role == 'user' else 'Assistant'} · {iso(message.created_at) or ''}",
                    "snippet": _snippet(message.content, query_text),
                    "conversation_id": conv.id,
                    "message_id": message.id,
                    "created_at": iso(message.created_at),
                    "jump_url": f"/chat/{conv.id}",
                }
            )

    if scope in {"all", "notes"}:
        rows = db.scalars(
            select(SavedNote)
            .where(
                SavedNote.user_id == user.id,
                or_(
                    SavedNote.title.ilike(needle, escape="\\"),
                    SavedNote.content.ilike(needle, escape="\\"),
                ),
            )
            .order_by(SavedNote.updated_at.desc())
            .limit(limit)
        ).all()
        for note in rows:
            items.append(
                {
                    "kind": "note",
                    "id": note.id,
                    "title": note.title or "Saved answer",
                    "subtitle": f"Saved note{' · ' + note.folder if note.folder else ''}",
                    "snippet": _snippet(note.content, query_text),
                    "note_id": note.id,
                    "created_at": iso(note.updated_at),
                    "jump_url": f"/saved?note={note.id}",
                }
            )

    if scope in {"all", "quizzes"}:
        rows = db.scalars(
            select(QuizAttempt)
            .where(
                QuizAttempt.user_id == user.id,
                or_(
                    QuizAttempt.title.ilike(needle, escape="\\"),
                    cast(QuizAttempt.questions, Text).ilike(needle, escape="\\"),
                ),
            )
            .order_by(QuizAttempt.started_at.desc())
            .limit(limit)
        ).all()
        for attempt in rows:
            matched_question = ""
            for question in attempt.questions or []:
                text = str(question.get("question") or "")
                if query_text.lower() in text.lower():
                    matched_question = text
                    break
            items.append(
                {
                    "kind": "quiz",
                    "id": attempt.id,
                    "title": attempt.title,
                    "subtitle": f"Quiz · {attempt.status} · {int(attempt.score or 0)}/{int(attempt.total or len(attempt.questions or []))}",
                    "snippet": _snippet(matched_question or attempt.title, query_text),
                    "quiz_id": attempt.id,
                    "created_at": iso(attempt.started_at),
                    "jump_url": f"/quiz/result/{attempt.id}" if attempt.status == "completed" else f"/quiz/attempt/{attempt.id}",
                }
            )

    return {"query": query_text, "scope": scope, "items": items[:limit], "total": len(items)}

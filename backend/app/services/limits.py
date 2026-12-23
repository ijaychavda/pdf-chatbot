from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Plan, UsageDaily, User, utcnow

DEFAULT_PLANS: dict[str, dict[str, Any]] = {
    "free": {
        "name": "Free",
        "storage_quota_bytes": 500 * 1024 * 1024,
        "max_file_mb": 50,
        "max_pages": 500,
        "daily_chat_limit": 100,
        "daily_quiz_limit": 20,
        "features_json": {"compare": False, "flashcards": True},
        "sort_order": 0,
    },
    "pro": {
        "name": "Pro",
        "storage_quota_bytes": 5 * 1024 * 1024 * 1024,
        "max_file_mb": 200,
        "max_pages": 2000,
        "daily_chat_limit": 1000,
        "daily_quiz_limit": 200,
        "features_json": {"compare": True, "flashcards": True},
        "sort_order": 1,
    },
    "enterprise": {
        "name": "Enterprise",
        "storage_quota_bytes": 50 * 1024 * 1024 * 1024,
        "max_file_mb": 500,
        "max_pages": 10000,
        "daily_chat_limit": 10000,
        "daily_quiz_limit": 2000,
        "features_json": {"compare": True, "flashcards": True},
        "sort_order": 2,
    },
}


def ensure_default_plans(db: Session) -> None:
    """Seed default plan rows lazily if the plans table is empty."""
    existing = {row.slug for row in db.scalars(select(Plan)).all()}
    if len(existing) >= len(DEFAULT_PLANS):
        return
    now = utcnow()
    for slug, spec in DEFAULT_PLANS.items():
        if slug in existing:
            continue
        db.add(
            Plan(
                slug=slug,
                name=spec["name"],
                storage_quota_bytes=spec["storage_quota_bytes"],
                max_file_mb=spec["max_file_mb"],
                max_pages=spec["max_pages"],
                daily_chat_limit=spec["daily_chat_limit"],
                daily_quiz_limit=spec["daily_quiz_limit"],
                features_json=dict(spec["features_json"]),
                is_active=True,
                sort_order=spec["sort_order"],
                created_at=now,
                updated_at=now,
            )
        )
    db.flush()


def get_plan(db: Session, tier: str | None) -> dict[str, Any]:
    slug = (tier or "free").lower()
    row = db.scalar(select(Plan).where(Plan.slug == slug, Plan.is_active.is_(True)))
    if row is not None:
        return {
            "slug": row.slug,
            "name": row.name,
            "storage_quota_bytes": int(row.storage_quota_bytes),
            "max_file_mb": int(row.max_file_mb),
            "max_pages": int(row.max_pages),
            "daily_chat_limit": int(row.daily_chat_limit),
            "daily_quiz_limit": int(row.daily_quiz_limit),
            "features_json": dict(row.features_json or {}),
        }
    spec = DEFAULT_PLANS.get(slug, DEFAULT_PLANS["free"])
    return {"slug": slug, **spec}


def resolve_user_limits(db: Session, user: User) -> dict[str, Any]:
    """Limit precedence: per-user override > plan tier > global default."""
    from app.core.config import get_settings

    settings = get_settings()
    plan = get_plan(db, getattr(user, "plan_tier", "free"))
    default_quota = settings.default_storage_quota_bytes
    user_quota = int(user.storage_quota_b or 0)
    quota = user_quota if user_quota and user_quota != default_quota else int(plan["storage_quota_bytes"])
    return {
        "storage_quota_bytes": quota,
        "max_file_mb": int(user.max_file_mb_override) if user.max_file_mb_override else int(plan["max_file_mb"]),
        "max_pages": int(plan["max_pages"]),
        "daily_chat_limit": (
            int(user.daily_chat_limit) if user.daily_chat_limit is not None else int(plan["daily_chat_limit"])
        ),
        "daily_quiz_limit": (
            int(user.daily_quiz_limit) if user.daily_quiz_limit is not None else int(plan["daily_quiz_limit"])
        ),
        "features": plan.get("features_json", {}),
        "plan": plan,
    }


# --------------------------------------------------------------------------- usage counters


def today_utc() -> date:
    return datetime.now(timezone.utc).date()


def _get_or_create_usage(db: Session, user_id: str, day: date | None = None) -> UsageDaily:
    day = day or today_utc()
    row = db.get(UsageDaily, (day, user_id))
    if row is None:
        row = UsageDaily(
            date=day,
            user_id=user_id,
            messages_count=0,
            prompt_tokens=0,
            output_tokens=0,
            uploads_count=0,
            ocr_pages=0,
            quizzes_generated=0,
            avg_latency_ms=0.0,
        )
        db.add(row)
        db.flush()
    return row


def increment_usage(
    db: Session,
    user_id: str,
    *,
    messages: int = 0,
    prompt_tokens: int = 0,
    output_tokens: int = 0,
    uploads: int = 0,
    ocr_pages: int = 0,
    quizzes: int = 0,
    latency_ms: int | float | None = None,
) -> UsageDaily:
    row = _get_or_create_usage(db, user_id)
    old_count = int(row.messages_count or 0)
    if messages:
        row.messages_count = old_count + messages
    if prompt_tokens:
        row.prompt_tokens = int(row.prompt_tokens or 0) + prompt_tokens
    if output_tokens:
        row.output_tokens = int(row.output_tokens or 0) + output_tokens
    if uploads:
        row.uploads_count = int(row.uploads_count or 0) + uploads
    if ocr_pages:
        row.ocr_pages = int(row.ocr_pages or 0) + ocr_pages
    if quizzes:
        row.quizzes_generated = int(row.quizzes_generated or 0) + quizzes
    if latency_ms is not None:
        new_count = max(1, old_count + max(1, messages))
        prev_avg = float(row.avg_latency_ms or 0.0)
        row.avg_latency_ms = round(((prev_avg * old_count) + float(latency_ms)) / new_count, 2)
    db.flush()
    return row


def get_today_usage(db: Session, user_id: str) -> dict[str, Any]:
    row = db.get(UsageDaily, (today_utc(), user_id))
    if row is None:
        return {
            "messages_count": 0,
            "prompt_tokens": 0,
            "output_tokens": 0,
            "uploads_count": 0,
            "ocr_pages": 0,
            "quizzes_generated": 0,
            "avg_latency_ms": 0.0,
        }
    return {
        "messages_count": int(row.messages_count or 0),
        "prompt_tokens": int(row.prompt_tokens or 0),
        "output_tokens": int(row.output_tokens or 0),
        "uploads_count": int(row.uploads_count or 0),
        "ocr_pages": int(row.ocr_pages or 0),
        "quizzes_generated": int(row.quizzes_generated or 0),
        "avg_latency_ms": float(row.avg_latency_ms or 0.0),
    }


def enforce_daily_limit(db: Session, user: User, kind: str) -> None:
    """Raise 429 when the user's daily chat or quiz allowance is exhausted."""
    if kind not in {"chat", "quiz"}:
        return
    limits = resolve_user_limits(db, user)
    usage = get_today_usage(db, user.id)
    if kind == "chat" and usage["messages_count"] >= limits["daily_chat_limit"]:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"You've reached today's chat limit ({limits['daily_chat_limit']} messages). Try again tomorrow.",
        )
    if kind == "quiz" and usage["quizzes_generated"] >= limits["daily_quiz_limit"]:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"You've reached today's quiz limit ({limits['daily_quiz_limit']} quizzes). Try again tomorrow.",
        )

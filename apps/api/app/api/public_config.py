from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.core.config import get_settings

router = APIRouter(tags=["config"])


@router.get("/config/public")
def public_config() -> dict[str, Any]:
    """Unauthenticated runtime flags used by the web shell (extended by the settings phase)."""
    settings = get_settings()
    return {
        "maintenance_mode": bool(settings.maintenance_mode),
        "signup_open": True,
        "announcements": [],
        "feature_flags": {},
    }

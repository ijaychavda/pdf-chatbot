from __future__ import annotations

import base64
import hashlib
import hmac
import os
import threading
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import SystemSetting, utcnow

SECRET_KEYS = {
    "llm_api_key",
    "embedding_api_key",
    "ocr_api_key",
    "smtp_password",
    "s3_secret_access_key",
}

SETTING_CATEGORIES: dict[str, str] = {
    "llm_base_url": "providers",
    "llm_api_key": "providers",
    "llm_model": "providers",
    "embedding_base_url": "providers",
    "embedding_api_key": "providers",
    "embedding_model": "providers",
    "embedding_backend": "providers",
    "local_embedding_model": "providers",
    "reranker_enabled": "providers",
    "reranker_model": "providers",
    "ocr_model": "providers",
    "ocr_base_url": "providers",
    "ocr_api_key": "providers",
    "dense_top_k": "retrieval",
    "keyword_top_k": "retrieval",
    "rrf_k": "retrieval",
    "rerank_top_n": "retrieval",
    "max_chunks_per_doc": "retrieval",
    "min_evidence_score": "retrieval",
    "min_keyword_coverage": "retrieval",
    "min_evidence_matches": "retrieval",
    "max_file_mb": "uploads",
    "max_pages": "uploads",
    "max_files_per_batch": "uploads",
    "chunk_target_tokens": "uploads",
    "chunk_overlap_tokens": "uploads",
    "default_storage_quota_mb": "uploads",
    "rate_limit_enabled": "platform",
    "signup_open": "platform",
    "invite_only": "platform",
    "maintenance_mode": "platform",
    "enforce_mfa_roles": "platform",
    "smtp_host": "email",
    "smtp_port": "email",
    "smtp_user": "email",
    "smtp_password": "email",
    "smtp_from": "email",
    "smtp_tls": "email",
}

DEFAULT_KEYS = list(SETTING_CATEGORIES.keys())

_cache_lock = threading.Lock()
_cache: dict[str, Any] | None = None
_cache_at = 0.0
_CACHE_TTL_SECONDS = 5.0
_original_defaults: dict[str, Any] | None = None


def _original_default(key: str) -> Any:
    """Environment-level default captured before any runtime overrides mutate Settings."""
    global _original_defaults
    if _original_defaults is None:
        settings = get_settings()
        _original_defaults = {k: getattr(settings, k, None) for k in DEFAULT_KEYS}
    return _original_defaults.get(key)


# --------------------------------------------------------------------------- secret encryption


def _derive_key() -> bytes:
    return hashlib.sha256(("pdfchat-secret:" + get_settings().secret_key).encode("utf-8")).digest()


def _keystream(nonce: bytes, length: int) -> bytes:
    key = _derive_key()
    out = bytearray()
    counter = 0
    while len(out) < length:
        out.extend(hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest())
        counter += 1
    return bytes(out[:length])


def encrypt_secret(value: str) -> str:
    """Encrypt a secret at rest with a stdlib-only authenticated stream cipher."""
    raw = (value or "").encode("utf-8")
    nonce = os.urandom(16)
    cipher = bytes(b ^ k for b, k in zip(raw, _keystream(nonce, len(raw))))
    mac = hmac.new(_derive_key(), nonce + cipher, hashlib.sha256).digest()
    return "enc:v1:" + base64.urlsafe_b64encode(nonce + mac + cipher).decode("ascii")


def decrypt_secret(stored: str | None) -> str:
    if not stored:
        return ""
    if not stored.startswith("enc:v1:"):
        return stored
    try:
        blob = base64.urlsafe_b64decode(stored[len("enc:v1:") :].encode("ascii"))
        nonce, mac, cipher = blob[:16], blob[16:48], blob[48:]
        expected = hmac.new(_derive_key(), nonce + cipher, hashlib.sha256).digest()
        if not hmac.compare_digest(mac, expected):
            return ""
        plain = bytes(b ^ k for b, k in zip(cipher, _keystream(nonce, len(cipher))))
        return plain.decode("utf-8")
    except Exception:
        return ""


def mask_secret(value: Any) -> str:
    text = str(value or "")
    if not text:
        return ""
    if len(text) <= 8:
        return "••••••••"
    return f"{text[:3]}...{text[-4:]}"


# --------------------------------------------------------------------------- settings access


def invalidate_cache() -> None:
    global _cache, _cache_at
    with _cache_lock:
        _cache = None
        _cache_at = 0.0


def _default_value(key: str) -> Any:
    return _original_default(key)


def _load_overrides(db: Session) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for row in db.scalars(select(SystemSetting)).all():
        if row.key not in DEFAULT_KEYS:
            continue
        value = decrypt_secret(row.value_json) if row.is_secret and isinstance(row.value_json, str) else row.value_json
        out[row.key] = value
    return out


def get_effective_settings(db: Session) -> dict[str, Any]:
    """Merged runtime configuration: DB overrides with .env fallback, short TTL cache."""
    global _cache, _cache_at
    now = time.monotonic()
    with _cache_lock:
        if _cache is not None and now - _cache_at < _CACHE_TTL_SECONDS:
            return dict(_cache)
    merged: dict[str, Any] = {key: _default_value(key) for key in DEFAULT_KEYS}
    try:
        merged.update(_load_overrides(db))
    except Exception:
        pass
    with _cache_lock:
        _cache = merged
        _cache_at = now
    return dict(merged)


def get_setting(db: Session, key: str, default: Any = None) -> Any:
    value = get_effective_settings(db).get(key)
    if value is None:
        defaults = _default_value(key)
        return defaults if defaults is not None else default
    return value


def set_setting(
    db: Session,
    key: str,
    value: Any,
    *,
    updated_by: str | None = None,
    category: str | None = None,
) -> SystemSetting:
    is_secret = key in SECRET_KEYS
    stored_value = encrypt_secret(str(value)) if is_secret and value is not None else value
    row = db.get(SystemSetting, key)
    if row is None:
        row = SystemSetting(
            key=key,
            value_json=stored_value,
            is_secret=is_secret,
            category=category or SETTING_CATEGORIES.get(key, "general"),
            updated_by=updated_by,
            updated_at=utcnow(),
        )
        db.add(row)
    else:
        row.value_json = stored_value
        row.is_secret = is_secret
        if category:
            row.category = category
        row.updated_by = updated_by
        row.updated_at = utcnow()
    db.flush()
    invalidate_cache()
    return row


def setting_out(row: SystemSetting) -> dict[str, Any]:
    value = decrypt_secret(row.value_json) if row.is_secret and isinstance(row.value_json, str) else row.value_json
    return {
        "key": row.key,
        "value": mask_secret(value) if row.is_secret else value,
        "masked_value": mask_secret(value) if row.is_secret else None,
        "is_secret": bool(row.is_secret),
        "category": row.category,
        "updated_by": row.updated_by,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def setting_defaults_out() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for key in DEFAULT_KEYS:
        value = _default_value(key)
        is_secret = key in SECRET_KEYS
        out.append(
            {
                "key": key,
                "value": mask_secret(value) if is_secret and value else ("" if is_secret and not value else value),
                "is_secret": is_secret,
                "category": SETTING_CATEGORIES.get(key, "general"),
                "source": "default",
            }
        )
    return out


# --------------------------------------------------------------------------- feature flags / announcements


def is_feature_enabled(db: Session, key: str, user: Any = None) -> bool:
    from app.models import FeatureFlag

    flag = db.get(FeatureFlag, key)
    if flag is None or not flag.enabled:
        return False
    roles = flag.allowed_roles or []
    if roles:
        if user is None or (getattr(user, "role", "user") or "user") not in roles:
            return False
    pct = int(flag.rollout_pct if flag.rollout_pct is not None else 100)
    if pct >= 100:
        return True
    if pct <= 0:
        return False
    ident = getattr(user, "id", None) or "anonymous"
    bucket = int(hashlib.sha256(f"{key}:{ident}".encode("utf-8")).hexdigest()[:8], 16) % 100
    return bucket < pct


def active_announcements(db: Session, *, role: str | None = None) -> list[dict[str, Any]]:
    from app.models import Announcement

    now = utcnow()
    rows = db.scalars(select(Announcement).where(Announcement.is_active.is_(True))).all()
    out: list[dict[str, Any]] = []
    for row in rows:
        if row.target_role and row.target_role != role:
            continue
        if row.starts_at is not None and row.starts_at > now:
            continue
        if row.ends_at is not None and row.ends_at < now:
            continue
        out.append(
            {
                "id": row.id,
                "title": row.title,
                "body": row.body,
                "severity": row.severity,
                "target_role": row.target_role,
            }
        )
    return out


def apply_runtime_overrides(db: Session | None = None) -> bool:
    """Apply DB runtime overrides onto the cached Settings object. Returns True when values changed."""
    own = False
    if db is None:
        from app.core.db import SessionLocal

        db = SessionLocal()
        own = True
    try:
        merged = get_effective_settings(db)
    finally:
        if own:
            db.close()
    settings = get_settings()
    changed = False
    for key, value in merged.items():
        if key not in DEFAULT_KEYS or value is None:
            continue
        if hasattr(settings, key) and getattr(settings, key) != value:
            try:
                setattr(settings, key, value)
                changed = True
            except Exception:
                pass
    if changed:
        try:
            from app.services.embeddings import reset_embedder
            from app.services.llm import reset_llm

            reset_embedder()
            reset_llm()
        except Exception:
            pass
    return changed

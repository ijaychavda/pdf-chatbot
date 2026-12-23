from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Response

from app.core.config import Settings, get_settings

ACCESS_COOKIE = "pdfchat_access"
REFRESH_COOKIE = "pdfchat_refresh"
CSRF_COOKIE = "pdfchat_csrf"

_hasher = PasswordHasher()  # Argon2id defaults (RFC 9106 low-memory profile)
_DUMMY_HASH = _hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        # Perform a dummy verification so response timing does not reveal missing accounts.
        try:
            _hasher.verify(_DUMMY_HASH, password)
        except (VerificationError, VerifyMismatchError, InvalidHashError):
            pass
        return False
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, VerifyMismatchError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_token(nbytes: int = 48) -> str:
    return secrets.token_urlsafe(nbytes)


def create_access_token(user_id: str, session_id: str, settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": user_id,
        "sid": session_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_expire_minutes)).timestamp()),
        "type": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access_token(token: str, settings: Settings | None = None) -> dict[str, Any] | None:
    settings = settings or get_settings()
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access" or not payload.get("sub") or not payload.get("sid"):
        return None
    return payload


def set_auth_cookies(
    response: Response,
    *,
    access_token: str,
    refresh_token: str,
    refresh_expires_at: datetime,
    settings: Settings | None = None,
) -> str:
    settings = settings or get_settings()
    csrf = secrets.token_urlsafe(32)
    access_max_age = settings.access_token_expire_minutes * 60
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    refresh_max_age = max(0, int((refresh_expires_at - now_naive).total_seconds()))
    common = {
        "secure": settings.cookie_secure,
        "samesite": "lax",
        "path": "/",
    }
    response.set_cookie(
        ACCESS_COOKIE, access_token, httponly=True, max_age=access_max_age, **common
    )
    response.set_cookie(
        REFRESH_COOKIE, refresh_token, httponly=True, max_age=refresh_max_age, **common
    )
    # Readable by the SPA to echo back in X-CSRF-Token (double-submit cookie pattern).
    response.set_cookie(CSRF_COOKIE, csrf, httponly=False, max_age=refresh_max_age, **common)
    return csrf


def clear_auth_cookies(response: Response, settings: Settings | None = None) -> None:
    settings = settings or get_settings()
    common = {"secure": settings.cookie_secure, "samesite": "lax", "path": "/"}
    for name in (ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, **common)

from __future__ import annotations

import math
from typing import Any

from fastapi import HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.rate_limit import limiter
from app.core.security import ACCESS_COOKIE, REFRESH_COOKIE, decode_access_token, hash_token
from app.models import User, UserSession, utcnow

SESSION_EXPIRED_DETAIL = "Your session has expired. Please sign in again."


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def device_label(user_agent: str | None) -> str:
    ua = (user_agent or "").strip()
    if not ua:
        return "Unknown device"
    browser = "Browser"
    if "Edg/" in ua or "EdgiOS" in ua:
        browser = "Edge"
    elif "OPR/" in ua or "Opera" in ua:
        browser = "Opera"
    elif "Chrome/" in ua or "CriOS" in ua:
        browser = "Chrome"
    elif "Firefox/" in ua or "FxiOS" in ua:
        browser = "Firefox"
    elif "Safari/" in ua:
        browser = "Safari"
    os_name = ""
    if "iPhone" in ua:
        os_name = "iPhone"
    elif "iPad" in ua:
        os_name = "iPad"
    elif "Android" in ua:
        os_name = "Android"
    elif "Windows" in ua:
        os_name = "Windows"
    elif "Mac OS X" in ua or "Macintosh" in ua:
        os_name = "macOS"
    elif "Linux" in ua:
        os_name = "Linux"
    return f"{browser} on {os_name}" if os_name else browser


def enforce_rate_limit(
    request: Request,
    bucket: str,
    limit: int,
    window_seconds: int,
    *,
    suffix: str = "",
) -> None:
    settings = get_settings()
    if not settings.rate_limit_enabled:
        return
    ident = suffix or client_ip(request)
    key = f"{bucket}:{ident}"
    retry = limiter.check(key, limit, window_seconds)
    if retry is not None:
        if retry >= 120:
            wait = f"about {math.ceil(retry / 60)} minutes"
        elif retry >= 60:
            wait = "about a minute"
        else:
            wait = f"{retry} seconds"
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests. Please try again in {wait}.",
            headers={"Retry-After": str(retry)},
        )


def get_current_user(request: Request) -> User:
    """Resolve the authenticated user from the httpOnly access cookie.

    Uses its own short-lived DB session so long-lived streaming responses never pin a request
    session open for the duration of the stream.
    """
    token = request.cookies.get(ACCESS_COOKIE)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please sign in to continue.",
            headers={"WWW-Authenticate": "Cookie"},
        )
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=SESSION_EXPIRED_DETAIL,
            headers={"WWW-Authenticate": "Cookie"},
        )
    now = utcnow()
    db = SessionLocal()
    try:
        session = db.get(UserSession, payload["sid"])
        if (
            session is None
            or session.user_id != payload["sub"]
            or session.revoked_at is not None
            or session.expires_at <= now
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=SESSION_EXPIRED_DETAIL,
                headers={"WWW-Authenticate": "Cookie"},
            )
        user = db.get(User, payload["sub"])
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=SESSION_EXPIRED_DETAIL,
                headers={"WWW-Authenticate": "Cookie"},
            )
        request.state.session_id = session.id
        request.state.user_id = user.id
        # Detach so attribute access keeps working after the session closes.
        db.expunge(user)
        return user
    finally:
        db.close()


def find_active_refresh_session(db: Session, raw_token: str | None) -> UserSession | None:
    if not raw_token:
        return None
    session = db.scalar(select_session_by_hash(db, hash_token(raw_token)))
    if session is None or session.revoked_at is not None or session.expires_at <= utcnow():
        return None
    return session


def select_session_by_hash(db: Session, token_hash: str) -> Any:
    from sqlalchemy import select

    return select(UserSession).where(UserSession.refresh_token_hash == token_hash)


def has_auth_cookie(request: Request) -> bool:
    return bool(request.cookies.get(ACCESS_COOKIE) or request.cookies.get(REFRESH_COOKIE))

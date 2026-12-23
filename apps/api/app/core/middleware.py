from __future__ import annotations

import json
import secrets
from urllib.parse import unquote

from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.security import ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
EXEMPT_EXACT = {
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
    "/api/v1/auth/verify-email",
}
EXEMPT_PREFIXES = ("/api/v1/auth/oauth/",)


def parse_cookie_header(header: str) -> dict[str, str]:
    cookies: dict[str, str] = {}
    for part in (header or "").split(";"):
        if "=" not in part:
            continue
        key, _, value = part.partition("=")
        key = key.strip()
        if key:
            cookies[key] = unquote(value.strip())
    return cookies


class SecurityMiddleware:
    """Pure-ASGI CSRF protection (double-submit cookie) + baseline security headers.

    Implemented as raw ASGI (not BaseHTTPMiddleware) so SSE streams pass through untouched.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path: str = scope.get("path", "")
        method: str = scope.get("method", "GET").upper()
        headers: dict[str, str] = {}
        for raw_key, raw_value in scope.get("headers", []):
            headers[raw_key.decode("latin-1").lower()] = raw_value.decode("latin-1")

        if method in UNSAFE_METHODS and path.startswith("/api/v1/"):
            exempt = path in EXEMPT_EXACT or path.startswith(EXEMPT_PREFIXES)
            if not exempt:
                cookies = parse_cookie_header(headers.get("cookie", ""))
                if cookies.get(ACCESS_COOKIE) or cookies.get(REFRESH_COOKIE):
                    cookie_token = cookies.get(CSRF_COOKIE, "")
                    header_token = headers.get("x-csrf-token", "")
                    if (
                        not cookie_token
                        or not header_token
                        or not secrets.compare_digest(cookie_token, header_token)
                    ):
                        body = json.dumps(
                            {
                                "detail": "Security check failed (CSRF token missing or invalid). Refresh the page and try again."
                            }
                        ).encode("utf-8")
                        await send(
                            {
                                "type": "http.response.start",
                                "status": 403,
                                "headers": [
                                    (b"content-type", b"application/json"),
                                    (b"content-length", str(len(body)).encode()),
                                    (b"cache-control", b"no-store"),
                                ],
                            }
                        )
                        await send({"type": "http.response.body", "body": body})
                        return

        async def send_with_headers(message: dict) -> None:
            if message["type"] == "http.response.start":
                existing = {k.lower() for k, _ in message.get("headers", [])}
                extra = [
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"strict-origin-when-cross-origin"),
                ]
                for key, value in extra:
                    if key not in existing:
                        message.setdefault("headers", []).append((key, value))
            await send(message)

        await self.app(scope, receive, send_with_headers)

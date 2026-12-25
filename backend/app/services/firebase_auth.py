"""Firebase Authentication ID-token verification scaffold.

Add FIREBASE_PROJECT_ID and a Firebase service account (JSON file or JSON env value)
to enable Firebase sign-in. Until configured, callers receive a clear configuration error.
"""

from __future__ import annotations

import json
import time
from functools import lru_cache
from pathlib import Path
from typing import Any


@lru_cache(maxsize=1)
def _firebase_jwk_client() -> Any:
    import jwt

    return jwt.PyJWKClient(
        "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
        cache_keys=True,
    )


class FirebaseNotConfigured(RuntimeError):
    pass


class FirebaseTokenError(ValueError):
    pass


def verify_firebase_id_token(id_token: str) -> dict[str, Any]:
    from app.core.config import get_settings

    settings = get_settings()
    if not settings.firebase_configured:
        raise FirebaseNotConfigured(
            "Firebase authentication is not configured. Set FIREBASE_PROJECT_ID in backend/.env."
        )
    try:
        import jwt
    except Exception as exc:  # pragma: no cover - dependency missing at runtime
        raise FirebaseTokenError("JWT verification dependency is unavailable.") from exc

    project_id = settings.firebase_project_id.strip()
    try:
        client = _firebase_jwk_client()
        signing_key = client.get_signing_key_from_jwt(id_token)
        payload = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=project_id,
            issuer=f"https://securetoken.google.com/{project_id}",
            options={"require": ["exp", "iat", "sub", "aud", "iss"]},
        )
    except Exception as exc:
        raise FirebaseTokenError("Firebase ID token is invalid or expired.") from exc

    if "auth_time" in payload:
        try:
            if int(payload["auth_time"]) > int(time.time()) + 60:
                raise FirebaseTokenError("Firebase ID token auth_time is in the future.")
        except (TypeError, ValueError) as exc:
            raise FirebaseTokenError("Firebase ID token auth_time is invalid.") from exc

    if not payload.get("sub"):
        raise FirebaseTokenError("Firebase ID token is missing a subject.")
    if not payload.get("email"):
        raise FirebaseTokenError("Firebase account has no email address.")
    return payload


def load_firebase_service_account() -> dict[str, Any]:
    """Load the optional service-account JSON for future server-side Firebase Admin use."""
    from app.core.config import get_settings

    settings = get_settings()
    if settings.firebase_service_account_json:
        return json.loads(settings.firebase_service_account_json)
    if settings.firebase_service_account_file:
        return json.loads(Path(settings.firebase_service_account_file).read_text(encoding="utf-8"))
    raise FirebaseNotConfigured("Firebase service account credentials are not configured.")

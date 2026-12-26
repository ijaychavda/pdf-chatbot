from __future__ import annotations

import base64
import hashlib
import io
from urllib.parse import parse_qs, urlparse

from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text

from app.api import auth as auth_module
from app.core.config import get_settings
from app.core.db import alembic_config
from tests.utils import headers, make_pdf, new_client, register, upload_one, unique_email

BASELINE_TABLES = {
    "users",
    "sessions",
    "password_reset_tokens",
    "collections",
    "documents",
    "document_chunks",
    "conversations",
    "conversation_documents",
    "messages",
    "message_citations",
    "saved_notes",
    "ingestion_jobs",
    "quiz_attempts",
}

QUIZ_PDF = make_pdf(
    [
        ("Overview", "The Orion telescope array was commissioned in 2024 and observes infrared wavelengths."),
        ("Instruments", "The primary mirror spans 6.5 meters and the array uses 18 hexagonal segments."),
        ("Operations", "Observations run 20 hours per day and data is archived every 12 hours."),
    ],
    title="Orion Telescope",
)


# --------------------------------------------------------------------------- Alembic migrations


def _cfg_for(url: str):
    cfg = alembic_config()
    cfg.attributes["database_url"] = url
    return cfg


def test_migration_upgrade_from_empty_and_over_baseline(tmp_path, client):
    url = f"sqlite:///{(tmp_path / 'empty.db').as_posix()}"
    cfg = _cfg_for(url)
    command.upgrade(cfg, "head")

    engine = create_engine(url)
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    assert BASELINE_TABLES <= tables
    assert "audit_logs" in tables
    assert "alembic_version" in tables

    user_cols = {c["name"]: c for c in insp.get_columns("users")}
    doc_cols = {c["name"]: c for c in insp.get_columns("documents")}
    assert "BIGINT" in str(user_cols["storage_quota_b"]["type"]).upper()
    assert "BIGINT" in str(doc_cols["size_bytes"]["type"]).upper()
    assert {"role", "status", "plan_tier", "suspended_reason", "deleted_at"} <= set(user_cols)
    assert "ix_users_email" in {i["name"] for i in insp.get_indexes("users")}
    assert "idx_chunks_user_doc" in {i["name"] for i in insp.get_indexes("document_chunks")}

    expected_head = ScriptDirectory.from_config(cfg).get_current_head()
    with engine.connect() as conn:
        version = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    assert version == expected_head
    engine.dispose()

    # Upgrade baseline explicitly, then upgrade again to head (idempotent chain).
    url2 = f"sqlite:///{(tmp_path / 'baseline.db').as_posix()}"
    cfg2 = _cfg_for(url2)
    command.upgrade(cfg2, "0001_baseline")
    engine2 = create_engine(url2)
    assert BASELINE_TABLES <= set(inspect(engine2).get_table_names())
    assert "role" not in {c["name"] for c in inspect(engine2).get_columns("users")}
    command.upgrade(cfg2, "head")
    assert BASELINE_TABLES <= set(inspect(engine2).get_table_names())
    assert "role" in {c["name"] for c in inspect(engine2).get_columns("users")}
    # Downgrade cleanly removes every table.
    command.downgrade(cfg2, "base")
    assert not (BASELINE_TABLES & set(inspect(engine2).get_table_names()))
    engine2.dispose()


def test_postgres_migration_quotes_string_defaults():
    cfg = _cfg_for("postgresql+psycopg://user:pass@localhost/db")
    cfg.output_buffer = io.StringIO()
    command.upgrade(cfg, "0002_admin_core", sql=True)
    sql = cfg.output_buffer.getvalue()
    assert "DEFAULT 'user'" in sql
    assert "DEFAULT 'active'" in sql
    assert "DEFAULT 'free'" in sql
    assert "DEFAULT active" not in sql


def test_programmatic_migrations_preserve_app_logging(tmp_path):
    import logging

    from app.core.observability import JsonFormatter
    from app.main import configure_logging

    root = logging.getLogger()
    saved_handlers = list(root.handlers)
    saved_level = root.level
    try:
        configure_logging("INFO", json_logs=True)
        cfg = _cfg_for(f"sqlite:///{(tmp_path / 'logging.db').as_posix()}")
        command.upgrade(cfg, "head")
        assert root.level == logging.INFO
        assert any(isinstance(h.formatter, JsonFormatter) for h in root.handlers)
        assert logging.getLogger("app.request").isEnabledFor(logging.INFO)
    finally:
        for handler in list(root.handlers):
            root.removeHandler(handler)
        for handler in saved_handlers:
            root.addHandler(handler)
        root.setLevel(saved_level)


# --------------------------------------------------------------------------- OAuth PKCE / state


class _FakeResponse:
    def __init__(self, status_code: int, data: dict) -> None:
        self.status_code = status_code
        self._data = data

    def json(self) -> dict:
        return self._data


class _FakeGoogleClient:
    calls: list[tuple[str, str, dict | None]] = []

    def __init__(self, *args, **kwargs) -> None:
        pass

    def __enter__(self):
        return self

    def __exit__(self, *exc) -> bool:
        return False

    def post(self, url: str, data: dict | None = None, headers: dict | None = None, **kwargs):
        _FakeGoogleClient.calls.append(("post", url, data))
        return _FakeResponse(200, {"access_token": "fake-google-access-token"})

    def get(self, url: str, headers: dict | None = None, **kwargs):
        _FakeGoogleClient.calls.append(("get", url, None))
        return _FakeResponse(
            200,
            {
                "email": unique_email("oauth"),
                "given_name": "OAuth",
                "family_name": "Tester",
                "picture": "https://example.com/avatar.png",
                "email_verified": True,
            },
        )


def test_oauth_requires_configuration(monkeypatch, client):
    settings = get_settings()
    monkeypatch.setattr(settings, "oauth_google_client_id", "")
    monkeypatch.setattr(settings, "oauth_google_client_secret", "")
    c = new_client()
    assert c.post("/api/v1/auth/oauth/google", json={"provider": "google"}).status_code == 501
    assert (
        c.get("/api/v1/auth/callback/google", params={"code": "code", "state": "state"}).status_code
        == 501
    )


def test_oauth_state_validation_and_pkce_exchange(monkeypatch, client):
    settings = get_settings()
    monkeypatch.setattr(settings, "oauth_google_client_id", "real-client-id")
    monkeypatch.setattr(settings, "oauth_google_client_secret", "real-client-secret")
    _FakeGoogleClient.calls = []
    monkeypatch.setattr(auth_module.httpx, "Client", _FakeGoogleClient)

    c = new_client()
    started = c.post("/api/v1/auth/oauth/google", json={"provider": "google"})
    assert started.status_code == 200, started.text
    oauth_url = started.json()["oauth_url"]
    parsed = urlparse(oauth_url)
    params = parse_qs(parsed.query)
    assert params["client_id"] == ["real-client-id"]
    assert "demo-client-id" not in oauth_url
    assert params["code_challenge_method"] == ["S256"]
    assert params["code_challenge"][0]
    state = params["state"][0]
    # State + verifier are stored in a signed httpOnly cookie, not in the URL.
    assert c.cookies.get("pdfchat_oauth_state")
    assert "code_verifier" not in oauth_url

    # Mismatched state is rejected before any token exchange happens.
    bad = c.get("/api/v1/auth/callback/google", params={"code": "auth-code", "state": "not-the-state"})
    assert bad.status_code == 400
    assert not any(call[0] == "post" for call in _FakeGoogleClient.calls)

    ok = c.get("/api/v1/auth/callback/google", params={"code": "auth-code", "state": state})
    assert ok.status_code == 200, ok.text
    assert ok.json()["user"]["email"].endswith("@test.pdfchat.app")
    assert c.cookies.get("pdfchat_access")

    posts = [call for call in _FakeGoogleClient.calls if call[0] == "post"]
    assert len(posts) == 1
    token_data = posts[0][2] or {}
    assert token_data["client_id"] == "real-client-id"
    assert token_data["client_secret"] == "real-client-secret"
    verifier = token_data["code_verifier"]
    expected_challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    )
    assert expected_challenge == params["code_challenge"][0]

    # The state cookie is single-use (cleared by the successful callback).
    assert not c.cookies.get("pdfchat_oauth_state")


def test_oauth_callback_without_state_cookie_rejected(monkeypatch, client):
    settings = get_settings()
    monkeypatch.setattr(settings, "oauth_google_client_id", "real-client-id")
    monkeypatch.setattr(settings, "oauth_google_client_secret", "real-client-secret")
    c = new_client()
    res = c.get("/api/v1/auth/callback/google", params={"code": "auth-code", "state": "anything"})
    assert res.status_code == 400


# --------------------------------------------------------------------------- Export + pagination


def test_account_export_includes_quiz_attempts(client):
    register(client)
    doc = upload_one(client, "Orion.pdf", QUIZ_PDF)
    generated = client.post(
        "/api/v1/quiz/generate",
        json={
            "selected_pdf_ids": [doc["id"]],
            "question_count": 5,
            "difficulty": "easy",
            "question_type": "mcq",
        },
        headers=headers(client),
    )
    assert generated.status_code == 201, generated.text
    quiz_id = generated.json()["quiz_id"]
    submitted = client.post(
        f"/api/v1/quiz/{quiz_id}/submit", json={"answers": {}}, headers=headers(client)
    )
    assert submitted.status_code == 200

    export = client.get("/api/v1/me/export")
    assert export.status_code == 200
    payload = export.json()
    assert "quiz_attempts" in payload
    exported = next(q for q in payload["quiz_attempts"] if q["id"] == quiz_id)
    assert exported["status"] == "completed"
    assert exported["questions"]
    assert exported["score"] == 0 and exported["total"] == len(exported["questions"])
    assert exported["started_at"] and exported["completed_at"]


def test_documents_tags_and_pagination_run_in_sql(client):
    register(client)
    docs = []
    for i in range(3):
        pdf = make_pdf([("Topic", f"Pagination test document number {i} about solar turbines.")])
        doc = upload_one(client, f"turbine-{i}.pdf", pdf)
        docs.append(doc)
    client.patch(f"/api/v1/documents/{docs[0]['id']}", json={"tags": ["Alpha", "Energy"]}, headers=headers(client))
    client.patch(f"/api/v1/documents/{docs[1]['id']}", json={"tags": ["Beta"]}, headers=headers(client))

    alpha = client.get("/api/v1/documents", params={"tag": "alpha"}).json()
    assert alpha["total"] == 1 and alpha["items"][0]["id"] == docs[0]["id"]

    page1 = client.get("/api/v1/documents", params={"limit": 2, "offset": 0, "sort": "name"}).json()
    page2 = client.get("/api/v1/documents", params={"limit": 2, "offset": 2, "sort": "name"}).json()
    assert page1["total"] == 3 and len(page1["items"]) == 2
    assert page2["total"] == 3 and len(page2["items"]) == 1
    names = [d["title"] for d in page1["items"] + page2["items"]]
    assert names == sorted(names, key=str.lower)

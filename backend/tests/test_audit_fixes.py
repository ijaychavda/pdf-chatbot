from __future__ import annotations

import time
from types import SimpleNamespace

import pytest

from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import Document, UsageDaily, User, utcnow
from app.schemas import Preferences
from app.services.mfa import totp_code
from app.services.parsers import inspect_file, parse_file
from app.services.pdf_parser import PdfParseError
from app.services.retrieval import _intent_sampling
from app.services.runtime_config import decrypt_secret, encrypt_secret
from tests.utils import headers, login, make_pdf, new_client, register, unique_email, upload_one


def _create_staff(role: str, password: str = "StaffPass123") -> tuple[object, str]:
    email = unique_email(role)
    with SessionLocal() as db:
        user = User(
            email=email,
            password_hash=hash_password(password),
            full_name=f"{role.title()} Person",
            email_verified=True,
            preferences=Preferences().model_dump(),
            storage_quota_b=500 * 1024 * 1024,
            role=role,
            status="active",
        )
        db.add(user)
        db.commit()
    c = new_client()
    assert login(c, email, password).status_code == 200
    return c, email


def test_parse_file_enforces_page_limit_for_all_formats():
    data = ("Solar project notes.\n\f" * 6).encode("utf-8")
    assert inspect_file(data, filename="notes.txt")["page_count"] >= 6
    with pytest.raises(PdfParseError, match="page limit"):
        parse_file(data, filename="notes.txt", max_pages=3)
    parsed = parse_file(data, filename="notes.txt", max_pages=10)
    assert parsed.page_count >= 6


def test_qa_bank_quiz_and_failed_quiz_respect_daily_quota(client):
    user = new_client()
    data = register(user, "qaquota")
    pdf = make_pdf([("Helios", "The Helios solar budget is $42 million and launched in June 2024.")])
    doc = upload_one(user, "qa-quota.pdf", pdf)
    with SessionLocal() as db:
        row = db.query(User).filter(User.email == data["email"]).one()
        row.daily_quiz_limit = 1
        db.commit()
    bank = user.post(
        "/api/v1/qa/generate",
        json={"document_ids": [doc["id"]], "style": "short", "max_items": 4},
        headers=headers(user),
    )
    assert bank.status_code == 201, bank.text
    bank_id = bank.json()["bank"]["id"]
    limited = user.post(f"/api/v1/qa/{bank_id}/quiz", headers=headers(user))
    assert limited.status_code == 429
    with SessionLocal() as db:
        usage = db.get(UsageDaily, (utcnow().date(), data["user"]["id"]))
        assert usage is not None and usage.quizzes_generated == 1

    failed_user = new_client()
    failed_data = register(failed_user, "quizfail")
    upload_one(failed_user, "quiz-fail.pdf", pdf)
    with SessionLocal() as db:
        row = db.query(User).filter(User.email == failed_data["email"]).one()
        row.daily_quiz_limit = 1
        db.commit()
    bad = failed_user.post(
        "/api/v1/quiz/generate",
        json={"selected_pdf_ids": [], "source_scope": "single_pdf", "question_count": 5},
        headers=headers(failed_user),
    )
    assert bad.status_code == 422
    with SessionLocal() as db:
        usage = db.get(UsageDaily, (utcnow().date(), failed_data["user"]["id"]))
        assert usage is None or usage.quizzes_generated == 0


def test_moderator_cannot_view_or_modify_privileged_content(client):
    owner_c, _ = _create_staff("admin")
    mod_c, _ = _create_staff("moderator")
    pdf = make_pdf(
        [
            (
                "Admin Doc",
                "The Helios solar project budget is $42 million. It launched in June 2024 across three regions. "
                "The Helios project has 18 turbines and produces 120 megawatts of power.",
            ),
            (
                "Nimbus Wind Farm",
                "The Nimbus wind farm has 18 turbines and costs $18 million to operate. "
                "It was completed in May 2023 and produces 90 megawatts of power.",
            ),
        ]
    )
    doc = upload_one(owner_c, "admin-doc.pdf", pdf)
    conv = owner_c.post(
        "/api/v1/conversations",
        json={"title": "Admin chat", "scope_mode": "all", "document_ids": []},
        headers=headers(owner_c),
    )
    assert conv.status_code == 201, conv.text
    conv_id = conv.json()["conversation"]["id"]
    quiz = owner_c.post(
        "/api/v1/quiz/generate",
        json={"selected_pdf_ids": [doc["id"]], "question_count": 5, "question_type": "mcq"},
        headers=headers(owner_c),
    )
    assert quiz.status_code == 201, quiz.text
    quiz_id = quiz.json()["quiz_id"]

    assert mod_c.get(f"/api/v1/admin/documents/{doc['id']}").status_code == 403
    assert mod_c.post(f"/api/v1/admin/documents/{doc['id']}/reindex").status_code == 403
    assert mod_c.post(
        "/api/v1/admin/documents/reindex-bulk", json={"document_ids": [doc["id"]]}
    ).status_code == 403
    assert mod_c.post("/api/v1/admin/documents/bulk-delete", json={"ids": [doc["id"]]}).status_code == 403
    assert mod_c.get(f"/api/v1/admin/conversations/{conv_id}").status_code == 403
    assert mod_c.patch(f"/api/v1/admin/conversations/{conv_id}", json={"title": "Hacked"}).status_code == 403
    assert mod_c.delete(f"/api/v1/admin/conversations/{conv_id}").status_code == 403
    assert mod_c.post("/api/v1/admin/conversations/bulk-delete", json={"ids": [conv_id]}).status_code == 403
    assert mod_c.get(f"/api/v1/admin/quizzes/{quiz_id}").status_code == 403
    assert mod_c.patch(f"/api/v1/admin/quizzes/{quiz_id}", json={"title": "Hacked"}).status_code == 403
    assert mod_c.delete(f"/api/v1/admin/quizzes/{quiz_id}").status_code == 403
    with SessionLocal() as db:
        assert db.get(Document, doc["id"]) is not None


def test_oauth_identity_serialized_and_passwordless_flows(client, monkeypatch):
    import app.services.firebase_auth as firebase_auth

    claims = {
        "sub": "firebase-identity-1",
        "email": unique_email("firebase-id"),
        "email_verified": True,
        "name": "Firebase Person",
    }
    monkeypatch.setattr(firebase_auth, "verify_firebase_id_token", lambda token: claims)
    browser = new_client()
    res = browser.post("/api/v1/auth/firebase", json={"id_token": "x" * 30})
    assert res.status_code == 200, res.text
    user = res.json()["user"]
    assert user["has_password"] is False
    assert user["preferences"]["oauth_provider"] == "firebase"

    me = browser.get("/api/v1/me").json()["user"]
    assert me["has_password"] is False and me["preferences"]["oauth_provider"] == "firebase"

    # Updating preferences must not strip the stored OAuth provider.
    updated = browser.patch("/api/v1/me", json={"preferences": {"theme": "dark"}}, headers=headers(browser))
    assert updated.status_code == 200, updated.text
    assert updated.json()["user"]["preferences"]["oauth_provider"] == "firebase"
    assert updated.json()["user"]["preferences"]["theme"] == "dark"

    # Passwordless accounts can set a first password without a current password.
    changed = browser.post(
        "/api/v1/me/change-password",
        json={"new_password": "NewPassword123"},
        headers=headers(browser),
    )
    assert changed.status_code == 200, changed.text
    assert browser.get("/api/v1/me").json()["user"]["has_password"] is True

    # Missing email_verified claim is rejected rather than treated as verified.
    claims.pop("email_verified")
    unverified = new_client().post("/api/v1/auth/firebase", json={"id_token": "y" * 30})
    assert unverified.status_code == 400

    # Forgot-password now works for passwordless accounts as well.
    claims = {
        "sub": "firebase-identity-2",
        "email": unique_email("firebase-reset"),
        "email_verified": True,
        "name": "Reset Person",
    }
    monkeypatch.setattr(firebase_auth, "verify_firebase_id_token", lambda token: claims)
    other = new_client()
    assert other.post("/api/v1/auth/firebase", json={"id_token": "z" * 30}).status_code == 200
    forgot = new_client().post("/api/v1/auth/forgot-password", json={"email": claims["email"]})
    assert forgot.status_code == 200
    assert forgot.json().get("reset_token")


def test_quiz_questions_include_live_feedback_fields(client):
    user = new_client()
    register(user, "quizfeedback")
    pdf = make_pdf([("Helios", "The Helios solar project has a $42 million budget and launched in June 2024.")])
    doc = upload_one(user, "feedback.pdf", pdf)
    gen = user.post(
        "/api/v1/quiz/generate",
        json={"selected_pdf_ids": [doc["id"]], "question_count": 5, "question_type": "mcq"},
        headers=headers(user),
    )
    assert gen.status_code == 201, gen.text
    questions = gen.json()["questions"]
    assert questions
    for q in questions:
        assert "correct_answer_index" in q
        assert "explanation" in q and "source_document" in q


def test_collection_parent_cycle_is_rejected(client):
    user = new_client()
    register(user, "cycles")
    a = user.post("/api/v1/collections", json={"name": "Alpha"}, headers=headers(user)).json()["collection"]["id"]
    b = user.post("/api/v1/collections", json={"name": "Beta"}, headers=headers(user)).json()["collection"]["id"]
    assert user.patch(f"/api/v1/collections/{a}", json={"parent_id": b}, headers=headers(user)).status_code == 200
    cycle = user.patch(f"/api/v1/collections/{b}", json={"parent_id": a}, headers=headers(user))
    assert cycle.status_code == 422


def test_mfa_disable_rejects_replayed_code(client):
    user = new_client()
    register(user, "mfareplaydisable")
    setup = user.post("/api/v1/mfa/setup", headers=headers(user)).json()
    secret = setup["secret"]
    code = totp_code(secret)
    assert user.post("/api/v1/mfa/enable", json={"code": code}, headers=headers(user)).status_code == 200
    replay = user.post("/api/v1/mfa/disable", json={"code": code}, headers=headers(user))
    assert replay.status_code == 401
    fresh = totp_code(secret, for_time=time.time() + 30)
    disabled = user.post("/api/v1/mfa/disable", json={"code": fresh}, headers=headers(user))
    assert disabled.status_code == 200, disabled.text


def test_intent_sampling_spreads_budget_across_many_documents():
    doc_ids = [f"doc-{i}" for i in range(10)]
    rows = [
        SimpleNamespace(
            id=f"chunk-{doc_id}",
            document_id=doc_id,
            page_number=1,
            section_title=None,
            content=f"Content for {doc_id}",
            original_name=f"{doc_id}.pdf",
            title=doc_id,
        )
        for doc_id in doc_ids
    ]
    picked = _intent_sampling(rows, doc_ids, top_n=4, rrf_k=60)
    picked_docs = [chunk.document_id for chunk in picked]
    assert len(picked_docs) == 4
    assert len(set(picked_docs)) == 4
    # Budget is spread over the whole list rather than truncated to the first four docs.
    assert any(doc_id not in doc_ids[:4] for doc_id in picked_docs)


def test_secret_encryption_uses_aead_and_rejects_tampering():
    encrypted = encrypt_secret("super-secret-value")
    assert encrypted.startswith("enc:v2:")
    assert decrypt_secret(encrypted) == "super-secret-value"
    tampered = encrypted[:-2] + ("AA" if not encrypted.endswith("AA") else "BB")
    assert decrypt_secret(tampered) == ""

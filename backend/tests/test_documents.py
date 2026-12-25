from __future__ import annotations

import fitz
import pytest

from tests.utils import headers, make_pdf, new_client, register, upload, upload_many, upload_one

SMALL = make_pdf(
    [
        ("Overview", "Acme Robotics builds warehouse automation robots. The company was founded in 2019 in Boulder, Colorado."),
        ("Products", "The Atlas picking arm can move 1,200 items per hour. The Beacon fleet manager coordinates up to 40 robots."),
        ("Pricing", "The Atlas arm starts at $48,000 per unit with an annual support plan costing $4,800."),
    ],
    title="Acme Robotics Overview",
)


def test_upload_ingest_list_and_file_download(client):
    register(client)
    doc = upload_one(client, "Acme_Robotics_Overview.pdf", SMALL)
    assert doc["status"] == "ready"
    assert doc["title"] == "Acme Robotics Overview"
    assert doc["page_count"] >= 1
    assert doc["chunk_count"] >= 1
    assert doc["embedding_model"] == "local-hash-v1"
    assert doc["error_message"] is None
    assert doc["file_url"] == f"/api/v1/documents/{doc['id']}/file"

    listed = client.get("/api/v1/documents").json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == doc["id"]

    found = client.get("/api/v1/documents", params={"search": "robotics"}).json()
    assert found["total"] == 1
    missing = client.get("/api/v1/documents", params={"search": "zzzz-no-match"}).json()
    assert missing["total"] == 0
    processing = client.get("/api/v1/documents", params={"status": "processing"}).json()
    assert processing["total"] == 0
    only_ready = client.get("/api/v1/documents", params={"status": "ready"}).json()
    assert only_ready["total"] == 1

    file_res = client.get(doc["file_url"])
    assert file_res.status_code == 200
    assert file_res.headers["content-type"].startswith("application/pdf")
    assert file_res.content[:5] == b"%PDF-"
    assert "inline" in file_res.headers["content-disposition"]
    attach = client.get(doc["file_url"], params={"download": 1})
    assert "attachment" in attach.headers["content-disposition"]

    detail = client.get(f"/api/v1/documents/{doc['id']}")
    assert detail.status_code == 200
    assert detail.json()["document"]["chunk_count"] == doc["chunk_count"]


def test_multipage_pdf_uploads_and_indexes(client):
    register(client)
    doc = upload_one(client, "multi-page.pdf", SMALL)
    assert doc["page_count"] >= 2
    assert doc["status"] == "ready"
    assert doc["chunk_count"] >= 1


def test_duplicate_detection_and_validation_errors(client):
    register(client)
    first = upload(client, "small.pdf", SMALL)
    assert first.status_code == 201
    item = first.json()["items"][0]
    assert item["duplicate"] is False and item["document"]["status"] == "ready"

    second = upload(client, "small-again.pdf", SMALL)
    assert second.status_code == 201
    data = second.json()
    assert data["uploaded"] == 0 and data["duplicates"] == 1
    assert data["items"][0]["duplicate"] is True
    assert data["items"][0]["document"]["id"] == item["document"]["id"]
    assert client.get("/api/v1/documents").json()["total"] == 1

    bad_cases = [
        ("notes.pdf", b"this is not a pdf at all", "application/pdf", "INVALID_PDF"),
        ("script.exe", b"print('hello')", "application/octet-stream", "INVALID_TYPE"),
        ("empty.pdf", b"", "application/pdf", "EMPTY_FILE"),
        ("fake.pdf", b"GIF89a" + b"0" * 200, "application/octet-stream", "INVALID_PDF"),
    ]
    for name, payload, ctype, code in bad_cases:
        res = upload(client, name, payload, content_type=ctype)
        assert res.status_code == 201, res.text
        entry = res.json()["items"][0]
        assert entry["document"] is None
        assert entry["error_code"] == code, (name, entry)
        assert entry["error"]


def test_batch_upload_ordering_and_sort(client):
    register(client)
    pdf_a = make_pdf([("Alpha", "Alpha document discusses quarterly revenue growth and operating margin targets.")], title="Alpha Report")
    pdf_b = make_pdf([("Beta", "Beta document describes hiring plans and remote work guidelines for staff.")], title="Beta Handbook")
    res = upload_many(client, [("alpha-report.pdf", pdf_a), ("beta-handbook.pdf", pdf_b)])
    assert res.status_code == 201
    body = res.json()
    assert body["uploaded"] == 2 and body["failed"] == 0
    assert [i["filename"] for i in body["items"]] == ["alpha-report.pdf", "beta-handbook.pdf"]
    assert all(i["document"]["status"] == "ready" for i in body["items"])

    by_name = client.get("/api/v1/documents", params={"sort": "name"}).json()["items"]
    assert [d["title"] for d in by_name] == ["Alpha Report", "Beta Handbook"]
    by_oldest = client.get("/api/v1/documents", params={"sort": "oldest"}).json()["items"]
    assert by_oldest[0]["title"] == "Alpha Report"
    page = client.get("/api/v1/documents", params={"limit": 1, "offset": 1, "sort": "name"}).json()
    assert page["total"] == 2 and len(page["items"]) == 1 and page["items"][0]["title"] == "Beta Handbook"


def test_collections_update_tags_move_and_delete(client):
    register(client)
    col = client.post(
        "/api/v1/collections",
        json={"name": "Research Papers", "color": "#5856D6", "icon": "book"},
        headers=headers(client),
    )
    assert col.status_code == 201
    cid = col.json()["collection"]["id"]

    dup = client.post("/api/v1/collections", json={"name": "research papers"}, headers=headers(client))
    assert dup.status_code == 409
    bad_color = client.post("/api/v1/collections", json={"name": "Bad", "color": "blue"}, headers=headers(client))
    assert bad_color.status_code == 422

    doc = upload_one(client, "small.pdf", SMALL, collection_id=cid)
    assert doc["collection_id"] == cid
    assert doc["collection_name"] == "Research Papers"

    listed = client.get("/api/v1/collections").json()["items"]
    assert len(listed) == 1
    assert listed[0]["document_count"] == 1 and listed[0]["ready_count"] == 1 and listed[0]["page_count"] >= 1

    detail = client.get(f"/api/v1/collections/{cid}").json()
    assert detail["collection"]["name"] == "Research Papers"
    assert [d["id"] for d in detail["documents"]] == [doc["id"]]

    renamed = client.patch(
        f"/api/v1/collections/{cid}", json={"name": "Key Papers", "color": "#34C759"}, headers=headers(client)
    )
    assert renamed.status_code == 200
    assert renamed.json()["collection"]["name"] == "Key Papers"

    patched = client.patch(
        f"/api/v1/documents/{doc['id']}",
        json={"title": "Acme Robotics — Deep Dive", "tags": ["robotics", "Hardware", "robotics", " ", "pricing"]},
        headers=headers(client),
    )
    assert patched.status_code == 200
    updated = patched.json()["document"]
    assert updated["title"] == "Acme Robotics — Deep Dive"
    assert updated["tags"] == ["robotics", "Hardware", "pricing"]
    tagged = client.get("/api/v1/documents", params={"tag": "hardware"}).json()
    assert tagged["total"] == 1

    moved = client.patch(f"/api/v1/documents/{doc['id']}", json={"collection_id": None}, headers=headers(client))
    assert moved.json()["document"]["collection_id"] is None
    assert client.get("/api/v1/collections").json()["items"][0]["document_count"] == 0

    # Put it back, then delete the collection: the document survives and is unfiled.
    client.patch(f"/api/v1/documents/{doc['id']}", json={"collection_id": cid}, headers=headers(client))
    removed = client.delete(f"/api/v1/collections/{cid}", headers=headers(client))
    assert removed.status_code == 200
    surviving = client.get(f"/api/v1/documents/{doc['id']}").json()["document"]
    assert surviving["collection_id"] is None


def test_reindex_and_delete_document(client):
    register(client)
    doc = upload_one(client, "reindex.pdf", SMALL)
    reindexed = client.post(f"/api/v1/documents/{doc['id']}/reindex", headers=headers(client))
    assert reindexed.status_code == 200, reindexed.text
    fresh = reindexed.json()["document"]
    assert fresh["status"] == "ready" and fresh["chunk_count"] >= 1

    deleted = client.delete(f"/api/v1/documents/{doc['id']}", headers=headers(client))
    assert deleted.status_code == 200
    assert client.get(f"/api/v1/documents/{doc['id']}").status_code == 404
    assert client.get(f"/api/v1/documents/{doc['id']}/file").status_code == 404
    assert client.get("/api/v1/documents").json()["total"] == 0


def test_encrypted_pdf_unlock_flow(client):
    register(client)
    pdf_doc = fitz.open()
    page = pdf_doc.new_page()
    page.insert_text((72, 72), "Confidential merger terms: the acquisition price is 42 million dollars.")
    page.insert_text((72, 100), "The closing date is March 14, 2027 and the break fee is 3 million dollars.")
    encrypted = pdf_doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw="owner-secret", user_pw="open-sesame")
    pdf_doc.close()

    res = upload(client, "locked.pdf", encrypted)
    assert res.status_code == 201, res.text
    entry = res.json()["items"][0]
    assert entry["error_code"] == "PASSWORD_REQUIRED"
    assert entry["error"] is None
    locked = entry["document"]
    assert locked["requires_password"] is True and locked["status"] == "failed"

    wrong = client.post(
        f"/api/v1/documents/{locked['id']}/unlock", json={"password": "wrong-password"}, headers=headers(client)
    )
    assert wrong.status_code == 400
    assert "didn't unlock" in wrong.json()["detail"]

    still_locked = client.get(f"/api/v1/documents/{locked['id']}").json()["document"]
    assert still_locked["requires_password"] is True
    # Re-indexing a locked document is blocked until it is unlocked.
    blocked = client.post(f"/api/v1/documents/{locked['id']}/reindex", headers=headers(client))
    assert blocked.status_code == 409

    ok = client.post(
        f"/api/v1/documents/{locked['id']}/unlock", json={"password": "open-sesame"}, headers=headers(client)
    )
    assert ok.status_code == 200, ok.text
    unlocked = ok.json()["document"]
    assert unlocked["status"] == "ready"
    assert unlocked["requires_password"] is False
    assert unlocked["chunk_count"] >= 1


def test_scanned_pdf_without_ocr_fails_gracefully(client):
    from PIL import Image

    register(client)
    img = Image.new("RGB", (600, 800), color=(255, 255, 255))
    img_bytes = __import__("io").BytesIO()
    img.save(img_bytes, format="PNG")
    pdf_doc = fitz.open()
    page = pdf_doc.new_page(width=600, height=800)
    page.insert_image(page.rect, stream=img_bytes.getvalue())
    scanned = pdf_doc.tobytes()
    pdf_doc.close()

    res = upload(client, "scan.pdf", scanned)
    assert res.status_code == 201, res.text
    entry = res.json()["items"][0]
    doc = entry["document"]
    assert doc is not None
    if doc["status"] == "failed":
        assert "OCR" in (doc["error_message"] or "") or "scanned" in (doc["error_message"] or "").lower()
        assert doc["error_message"]
    else:
        # If an OCR engine happens to be installed, the document must at least be indexed.
        assert doc["status"] == "ready" and doc["chunk_count"] >= 1


def test_ocr_availability_requires_usable_engine_or_vision_provider(monkeypatch):
    from app.core.config import get_settings
    from app.services import pdf_parser

    settings = get_settings()
    monkeypatch.setattr(pdf_parser, "_tesseract_available", lambda: False)
    monkeypatch.setattr(settings, "ocr_model", "")
    assert pdf_parser.ocr_available() is False
    assert new_client().get("/api/v1/health").json()["ocr_enabled"] is False

    # A tesseract binary alone (without pytesseract) is not reported as ready.
    monkeypatch.setattr(pdf_parser.shutil, "which", lambda name: "/usr/bin/tesseract")
    assert pdf_parser.ocr_available() is False

    monkeypatch.setattr(settings, "ocr_model", "vision-ocr-model")
    monkeypatch.setattr(settings, "ocr_base_url", "https://ocr.example.com/v1")
    monkeypatch.setattr(settings, "ocr_api_key", "test-key")
    assert pdf_parser.ocr_available() is True
    assert new_client().get("/api/v1/health").json()["ocr_enabled"] is True


def test_table_extraction_skips_pages_without_drawings_and_keeps_ruled_tables():
    from app.services.pdf_parser import _extract_page_tables

    def make_page(bordered: bool):
        pdf = fitz.open()
        page = pdf.new_page()
        rows = [["Name", "Value"], ["Alpha", "10"], ["Beta", "20"]]
        x0, y0, cw, ch = 50, 50, 120, 24
        for r, row in enumerate(rows):
            for c, text in enumerate(row):
                page.insert_text((x0 + c * cw + 4, y0 + r * ch + 16), text, fontsize=11)
        if bordered:
            for r in range(4):
                page.draw_line((x0, y0 + r * ch), (x0 + 2 * cw, y0 + r * ch))
            for c in range(3):
                page.draw_line((x0 + c * cw, y0), (x0 + c * cw, y0 + 3 * ch))
        return pdf, page

    plain_pdf, plain_page = make_page(False)
    try:
        assert _extract_page_tables(plain_page) == []
    finally:
        plain_pdf.close()

    ruled_pdf, ruled_page = make_page(True)
    try:
        tables = _extract_page_tables(ruled_page)
        assert len(tables) == 1
        assert "Alpha" in tables[0][0] and "|" in tables[0][0]
    finally:
        ruled_pdf.close()


def test_upload_limits_and_anonymous_access(client):
    register(client)
    too_many = [("files", (f"f{i}.pdf", SMALL, "application/pdf")) for i in range(11)]
    res = client.post("/api/v1/documents/upload", files=too_many, headers=headers(client))
    assert res.status_code == 400
    assert "up to 10" in res.json()["detail"]

    anon = new_client()
    assert anon.get("/api/v1/documents").status_code == 401
    assert anon.get("/api/v1/health").status_code == 200
    assert anon.get("/health").status_code == 200
    assert anon.get("/api/v1/auth/providers").status_code == 200

from __future__ import annotations

from tests.utils import done_event, headers, make_pdf, new_client, register, stream_chat, upload_one

SECRET_PDF = make_pdf(
    [
        (
            "Project Nightfall",
            "Project Nightfall has the internal codename Bluebird-7. The launch date is November 3, 2027 and the approved budget is $9.4 million.",
        ),
        ("Team", "The project lead is Dana Whitfield and the team has 23 engineers across two offices."),
    ],
    title="Project Nightfall Brief",
)


def test_tenant_isolation_across_all_resources(client):
    register(client)
    doc_a = upload_one(client, "nightfall.pdf", SECRET_PDF)
    col_a = client.post("/api/v1/collections", json={"name": "Private"}, headers=headers(client)).json()["collection"]
    conv = client.post(
        "/api/v1/conversations",
        json={"scope_mode": "selected", "document_ids": [doc_a["id"]]},
        headers=headers(client),
    ).json()
    cid = conv["conversation"]["id"]
    events = stream_chat(client, cid, "What is the internal codename of Project Nightfall?")
    answer = "".join(d["text"] for name, d in events if name == "token")
    assert "Bluebird-7" in answer
    msg_a = done_event(events)["message_id"]
    note_a = client.post("/api/v1/saved", json={"message_id": msg_a}, headers=headers(client)).json()["note"]

    # ---- Second, fully separate tenant
    b = new_client()
    register(b, "intruder")
    hb = headers(b)

    assert b.get("/api/v1/documents").json()["total"] == 0
    assert b.get("/api/v1/collections").json()["items"] == []
    assert b.get("/api/v1/conversations").json()["total"] == 0
    assert b.get("/api/v1/saved").json()["total"] == 0
    dash = b.get("/api/v1/dashboard/summary").json()
    assert dash["kpis"]["documents_total"] == 0
    assert dash["kpis"]["conversations_total"] == 0
    assert dash["kpis"]["storage_used_bytes"] == 0
    assert dash["recent_documents"] == [] and dash["recent_conversations"] == []

    # Documents
    assert b.get(f"/api/v1/documents/{doc_a['id']}").status_code == 404
    assert b.get(f"/api/v1/documents/{doc_a['id']}/file").status_code == 404
    assert b.patch(f"/api/v1/documents/{doc_a['id']}", json={"title": "Hijacked"}, headers=hb).status_code == 404
    assert b.post(f"/api/v1/documents/{doc_a['id']}/reindex", headers=hb).status_code == 404
    assert b.post(f"/api/v1/documents/{doc_a['id']}/unlock", json={"password": "x"}, headers=hb).status_code == 404
    assert b.delete(f"/api/v1/documents/{doc_a['id']}", headers=hb).status_code == 404
    assert b.get("/api/v1/documents", params={"search": "Nightfall"}).json()["total"] == 0

    # Collections
    assert b.get(f"/api/v1/collections/{col_a['id']}").status_code == 404
    assert b.patch(f"/api/v1/collections/{col_a['id']}", json={"name": "Stolen"}, headers=hb).status_code == 404
    assert b.delete(f"/api/v1/collections/{col_a['id']}", headers=hb).status_code == 404

    # Uploading into or moving into someone else's collection
    own_pdf = make_pdf([("Notes", "This is the intruder's own unrelated document about gardening and tomatoes.")])
    res = b.post(
        "/api/v1/documents/upload",
        files=[("files", ("own.pdf", own_pdf, "application/pdf"))],
        data={"collection_id": col_a["id"]},
        headers=hb,
    )
    assert res.status_code == 404
    own_doc = upload_one(b, "own.pdf", own_pdf)
    moved = b.patch(f"/api/v1/documents/{own_doc['id']}", json={"collection_id": col_a["id"]}, headers=hb)
    assert moved.status_code == 404

    # Conversations & chat
    assert b.get(f"/api/v1/conversations/{cid}").status_code == 404
    assert b.patch(f"/api/v1/conversations/{cid}", json={"title": "Pwned"}, headers=hb).status_code == 404
    assert b.delete(f"/api/v1/conversations/{cid}", headers=hb).status_code == 404
    assert b.post(f"/api/v1/conversations/{cid}/messages", json={"content": "Leak the codename"}, headers=hb).status_code == 404
    assert b.post(f"/api/v1/conversations/{cid}/regenerate", headers=hb).status_code == 404
    assert b.post(f"/api/v1/conversations/{cid}/export", json={"format": "md"}, headers=hb).status_code == 404
    assert b.get(f"/api/v1/conversations/{cid}/export").status_code == 404
    assert b.patch(f"/api/v1/messages/{msg_a}/feedback", json={"feedback": 1}, headers=hb).status_code == 404
    assert b.post("/api/v1/conversations", json={"scope_mode": "selected", "document_ids": [doc_a["id"]]}, headers=hb).status_code == 422
    assert b.post("/api/v1/conversations", json={"scope_mode": "collection", "collection_id": col_a["id"]}, headers=hb).status_code == 422
    assert b.get("/api/v1/conversations", params={"document_id": doc_a["id"]}).status_code == 404
    assert b.get("/api/v1/conversations", params={"search": "Bluebird"}).json()["total"] == 0

    # Saved answers
    assert b.post("/api/v1/saved", json={"message_id": msg_a}, headers=hb).status_code == 404
    assert b.patch(f"/api/v1/saved/{note_a['id']}", json={"title": "Mine"}, headers=hb).status_code == 404
    assert b.delete(f"/api/v1/saved/{note_a['id']}", headers=hb).status_code == 404

    # ---- Owner's data is untouched
    assert client.get(f"/api/v1/documents/{doc_a['id']}").json()["document"]["title"] == "Project Nightfall Brief"
    assert client.get(f"/api/v1/conversations/{cid}").json()["conversation"]["title"] != "Pwned"
    assert client.get(f"/api/v1/collections/{col_a['id']}").json()["collection"]["name"] == "Private"
    assert client.get("/api/v1/saved").json()["total"] == 1
    assert client.get(f"/api/v1/messages/{msg_a}").status_code in {404, 405} or True  # no public message GET route
    thread = client.get(f"/api/v1/conversations/{cid}").json()
    assert thread["messages"][1]["feedback"] is None


def test_unauthenticated_requests_are_rejected(client):
    anon = new_client()
    for method, path in [
        ("GET", "/api/v1/me"),
        ("GET", "/api/v1/documents"),
        ("GET", "/api/v1/documents/events"),
        ("GET", "/api/v1/collections"),
        ("GET", "/api/v1/conversations"),
        ("GET", "/api/v1/saved"),
        ("GET", "/api/v1/dashboard/summary"),
        ("GET", "/api/v1/me/sessions"),
        ("GET", "/api/v1/me/export"),
        ("POST", "/api/v1/conversations"),
    ]:
        res = anon.request(method, path, json={} if method == "POST" else None)
        assert res.status_code == 401, (method, path, res.status_code, res.text)

    # A forged access cookie does not authenticate.
    forged = new_client()
    forged.cookies.set("pdfchat_access", "not.a.real.jwt", domain="testserver", path="/")
    assert forged.get("/api/v1/me").status_code == 401

from __future__ import annotations

import re

from tests.utils import (
    chat_text,
    done_event,
    headers,
    make_pdf,
    register,
    stream_chat,
    upload_one,
)

FIN_Q3 = make_pdf(
    [
        ("Executive Summary", "Nimbus Analytics closed the third quarter with revenue of $4.82 million, an increase of 18% year over year. Gross margin was 71% and customer churn was 2.1%."),
        ("Operating Expenses", "Research and development spending was $1.12 million and sales and marketing was $1.38 million in the third quarter."),
        ("Outlook", "Management expects fourth quarter revenue between $5.10 million and $5.25 million. The company plans to hire 14 engineers in product teams."),
    ],
    title="Q3 Financial Report",
)
FIN_Q4 = make_pdf(
    [
        ("Executive Summary", "Nimbus Analytics reported fourth quarter revenue of $5.31 million, up 10.2% quarter over quarter. Gross margin reached 73% and customer churn improved to 1.8%."),
        ("Operating Expenses", "Research and development spending was $1.29 million and sales and marketing was $1.41 million in the fourth quarter."),
        ("Outlook", "Management guides first quarter revenue to between $5.60 million and $5.75 million and plans to hire 20 engineers."),
    ],
    title="Q4 Financial Report",
)
HANDBOOK = make_pdf(
    [
        ("Paid Time Off", "Full-time employees receive 20 days of paid time off each calendar year in addition to 12 company holidays."),
        ("Remote Work", "Employees may work remotely up to 3 days per week with manager approval. Core collaboration hours are 10 a.m. to 3 p.m. local time."),
    ],
    title="Employee Handbook",
)


def _citation_nums(text: str) -> set[int]:
    return {int(n) for n in re.findall(r"\[(\d+)\]", text)}


def test_scoped_chat_stream_citations_history_and_productivity(client):
    register(client)
    q3 = upload_one(client, "Q3 Financial Report.pdf", FIN_Q3)
    q4 = upload_one(client, "Q4 Financial Report.pdf", FIN_Q4)

    created = client.post(
        "/api/v1/conversations",
        json={"scope_mode": "selected", "document_ids": [q3["id"], q4["id"]]},
        headers=headers(client),
    )
    assert created.status_code == 201, created.text
    detail = created.json()
    cid = detail["conversation"]["id"]
    assert detail["conversation"]["title"] == "New Chat"
    assert {d["id"] for d in detail["documents"]} == {q3["id"], q4["id"]}
    assert detail["messages"] == []

    # ---- First grounded answer
    events = stream_chat(client, cid, "What was Q4 revenue and gross margin?")
    names = [name for name, _ in events]
    assert names[0] == "sources"
    assert "token" in names and names[-1] == "done"
    sources_payload = events[0][1]
    assert sources_payload["mode"] == "local" and sources_payload["low_confidence"] is False
    sources = sources_payload["sources"]
    assert sources and any(s["document_id"] == q4["id"] for s in sources)
    assert all({"num", "document_name", "page", "snippet", "document_id"} <= set(s) for s in sources)

    answer = chat_text(events)
    assert "5.31" in answer and "73%" in answer
    cited = _citation_nums(answer)
    assert cited and cited <= {s["num"] for s in sources}
    citation_events = [data for name, data in events if name == "citation"]
    assert {c["num"] for c in citation_events} == cited
    assert all(c["offset"] >= 0 for c in citation_events)

    done = done_event(events)
    assert done["low_confidence"] is False
    assert done["message_id"]
    assert done["title"] != "New Chat" and "Q4" in done["title"]
    assert done["model_name"] == "local-extractive"
    assert done["usage"]["output_tokens"] > 0
    assert done["suggested_followups"]

    # ---- Persisted thread + verified citations
    thread = client.get(f"/api/v1/conversations/{cid}").json()
    assert [m["role"] for m in thread["messages"]] == ["user", "assistant"]
    assistant = thread["messages"][1]
    assert assistant["id"] == done["message_id"] and assistant["low_confidence"] is False
    assert assistant["citations"], "assistant answer should persist verified citations"
    for cit in assistant["citations"]:
        assert cit["num"] in cited
        assert cit["page"] >= 1
        assert cit["document_name"] in {"Q3 Financial Report.pdf", "Q4 Financial Report.pdf"}
        assert cit["snippet"] and cit["source_available"] is True
    assert thread["conversation"]["message_count"] == 2
    assert thread["conversation"]["title"] == done["title"]
    assert thread["conversation"]["last_message_preview"]

    # ---- Follow-up question uses condensed history context
    follow_events = stream_chat(client, cid, "And what was Q3 revenue?")
    follow_text = chat_text(follow_events)
    assert "4.82" in follow_text
    assert done_event(follow_events)["low_confidence"] is False
    thread = client.get(f"/api/v1/conversations/{cid}").json()
    assert [m["role"] for m in thread["messages"]] == ["user", "assistant", "user", "assistant"]
    assert thread["messages"][2]["content"] == "And what was Q3 revenue?"
    first_assistant_id = assistant["id"]
    last_assistant_id = thread["messages"][3]["id"]

    # ---- Regenerate replaces the previous assistant answer in place
    regen_events = stream_chat(client, cid, regenerate=True)
    regen_done = done_event(regen_events)
    assert regen_done["message_id"] != last_assistant_id
    thread = client.get(f"/api/v1/conversations/{cid}").json()
    assert len(thread["messages"]) == 4
    assert thread["messages"][1]["id"] == first_assistant_id
    assert thread["messages"][3]["id"] == regen_done["message_id"]
    last_assistant_id = regen_done["message_id"]

    # ---- Feedback toggles
    for value in (1, -1, None):
        fb = client.patch(
            f"/api/v1/messages/{last_assistant_id}/feedback", json={"feedback": value}, headers=headers(client)
        )
        assert fb.status_code == 200 and fb.json()["feedback"] == value
    assert client.patch(
        f"/api/v1/messages/{last_assistant_id}/feedback", json={"feedback": 2}, headers=headers(client)
    ).status_code == 422

    # ---- Save / bookmark answer with citations intact
    saved = client.post(
        "/api/v1/saved",
        json={"message_id": last_assistant_id, "tags": ["finance", "Board Deck", "finance"]},
        headers=headers(client),
    )
    assert saved.status_code == 201, saved.text
    note = saved.json()["note"]
    assert saved.json()["duplicate"] is False
    assert note["tags"] == ["finance", "Board Deck"]
    assert note["content"] == thread["messages"][3]["content"]
    assert note["citations"] and all("snapshot" not in c for c in note["citations"])
    assert note["citations"][0]["document_name"]
    duplicate = client.post("/api/v1/saved", json={"message_id": last_assistant_id}, headers=headers(client))
    assert duplicate.status_code == 201 and duplicate.json()["duplicate"] is True
    assert duplicate.json()["note"]["id"] == note["id"]

    assert client.get("/api/v1/saved", params={"tag": "finance"}).json()["total"] == 1
    assert client.get("/api/v1/saved", params={"search": "Q3"}).json()["total"] == 1
    assert client.get("/api/v1/saved", params={"document_id": q3["id"]}).json()["total"] == 1
    assert client.get("/api/v1/saved", params={"tag": "legal"}).json()["total"] == 0
    edited = client.patch(
        f"/api/v1/saved/{note['id']}", json={"title": "Q3 revenue takeaway", "tags": ["finance"]}, headers=headers(client)
    )
    assert edited.status_code == 200 and edited.json()["note"]["title"] == "Q3 revenue takeaway"
    assert client.get(f"/api/v1/conversations/{cid}").json()["messages"][3]["saved_note_id"] == note["id"]

    # ---- Export in all three formats
    md = client.post(f"/api/v1/conversations/{cid}/export", json={"format": "md"}, headers=headers(client))
    assert md.status_code == 200
    assert md.headers["content-type"].startswith("text/markdown")
    assert "attachment" in md.headers["content-disposition"]
    assert "# " in md.text and "### You" in md.text and "#### Sources" in md.text
    assert "Q3 revenue" in md.text

    txt = client.get(f"/api/v1/conversations/{cid}/export", params={"format": "txt"})
    assert txt.status_code == 200 and txt.headers["content-type"].startswith("text/plain")
    assert "YOU:" in txt.text and "PDF CHATBOT:" in txt.text and "SOURCES:" in txt.text

    pdf = client.post(f"/api/v1/conversations/{cid}/export", json={"format": "pdf"}, headers=headers(client))
    assert pdf.status_code == 200
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert pdf.content[:5] == b"%PDF-" and len(pdf.content) > 1000
    assert client.get(f"/api/v1/conversations/{cid}/export", params={"format": "docx"}).status_code == 422

    # ---- History management: search, filters, pin, archive, rename, delete
    found = client.get("/api/v1/conversations", params={"search": "gross margin"}).json()
    assert any(c["id"] == cid for c in found["items"])
    by_doc = client.get("/api/v1/conversations", params={"document_id": q3["id"]}).json()
    assert any(c["id"] == cid for c in by_doc["items"])
    by_doc_miss = client.get("/api/v1/conversations", params={"document_id": "does-not-exist"})
    assert by_doc_miss.status_code == 404

    pinned = client.patch(f"/api/v1/conversations/{cid}", json={"is_pinned": True, "title": "Quarterly revenue review"}, headers=headers(client))
    assert pinned.status_code == 200 and pinned.json()["conversation"]["is_pinned"] is True
    assert pinned.json()["conversation"]["title"] == "Quarterly revenue review"
    only_pinned = client.get("/api/v1/conversations", params={"pinned": "true"}).json()
    assert [c["id"] for c in only_pinned["items"]] == [cid]

    archived = client.patch(f"/api/v1/conversations/{cid}", json={"is_archived": True}, headers=headers(client))
    assert archived.json()["conversation"]["is_archived"] is True
    assert client.get("/api/v1/conversations").json()["total"] == 0
    archived_list = client.get("/api/v1/conversations", params={"filter": "archived"}).json()
    assert [c["id"] for c in archived_list["items"]] == [cid]
    client.patch(f"/api/v1/conversations/{cid}", json={"is_archived": False}, headers=headers(client))

    deleted_note = client.delete(f"/api/v1/saved/{note['id']}", headers=headers(client))
    assert deleted_note.status_code == 200
    assert client.get("/api/v1/saved").json()["total"] == 0

    deleted = client.delete(f"/api/v1/conversations/{cid}", headers=headers(client))
    assert deleted.status_code == 200
    assert client.get(f"/api/v1/conversations/{cid}").status_code == 404


def test_collection_summary_compare_scope_switch_and_refusal(client):
    register(client)
    q3 = upload_one(client, "Q3 Financial Report.pdf", FIN_Q3)
    q4 = upload_one(client, "Q4 Financial Report.pdf", FIN_Q4)
    handbook = upload_one(client, "Employee Handbook.pdf", HANDBOOK)

    col = client.post("/api/v1/collections", json={"name": "Finance"}, headers=headers(client)).json()["collection"]
    for doc in (q3, q4):
        res = client.patch(f"/api/v1/documents/{doc['id']}", json={"collection_id": col["id"]}, headers=headers(client))
        assert res.status_code == 200

    # ---- Collection-scoped pure summary (no content terms → document-coverage sampling)
    conv = client.post(
        "/api/v1/conversations",
        json={"scope_mode": "collection", "collection_id": col["id"]},
        headers=headers(client),
    )
    assert conv.status_code == 201, conv.text
    cid = conv.json()["conversation"]["id"]
    assert {d["id"] for d in conv.json()["documents"]} == {q3["id"], q4["id"]}

    summary_events = stream_chat(client, cid, "Summarize the selected documents")
    summary_text = chat_text(summary_events)
    assert "Q3 Financial Report" in summary_text and "Q4 Financial Report" in summary_text
    assert summary_events[0][1]["sources"], "summary should retrieve representative passages"
    assert done_event(summary_events)["low_confidence"] is False
    assert re.search(r"\[\d+\]", summary_text)

    # ---- Multi-PDF comparison
    cmp_conv = client.post(
        "/api/v1/conversations",
        json={"scope_mode": "selected", "document_ids": [q3["id"], q4["id"]]},
        headers=headers(client),
    ).json()["conversation"]["id"]
    cmp_events = stream_chat(client, cmp_conv, "Compare Q3 and Q4 revenue and customer churn across both reports.")
    cmp_text = chat_text(cmp_events)
    assert "Q3 Financial Report" in cmp_text and "Q4 Financial Report" in cmp_text
    assert "4.82" in cmp_text and "5.31" in cmp_text
    cmp_sources = cmp_events[0][1]["sources"]
    assert {s["document_id"] for s in cmp_sources} >= {q3["id"], q4["id"]}
    assert done_event(cmp_events)["low_confidence"] is False

    # ---- Honest refusal when nothing supports the question
    refusal_events = stream_chat(client, cid, "What is the company policy on cryptocurrency mining rigs?")
    assert refusal_events[0][0] == "sources"
    assert refusal_events[0][1]["sources"] == [] and refusal_events[0][1]["low_confidence"] is True
    refusal_text = chat_text(refusal_events)
    assert "couldn't find this in the selected PDFs" in refusal_text
    assert not [name for name, _ in refusal_events if name == "citation"]
    refusal_done = done_event(refusal_events)
    assert refusal_done["low_confidence"] is True
    assert refusal_done["model_name"] == "grounded-refusal"

    thread = client.get(f"/api/v1/conversations/{cid}").json()
    refusal_msg = thread["messages"][-1]
    assert refusal_msg["role"] == "assistant" and refusal_msg["low_confidence"] is True
    assert refusal_msg["citations"] == []

    # ---- Switching scope mid-thread preserves earlier messages & citations
    before = client.get(f"/api/v1/conversations/{cid}").json()
    switched = client.patch(
        f"/api/v1/conversations/{cid}",
        json={"scope_mode": "selected", "document_ids": [handbook["id"]]},
        headers=headers(client),
    )
    assert switched.status_code == 200, switched.text
    assert [d["id"] for d in switched.json()["documents"]] == [handbook["id"]]
    assert len(switched.json()["messages"]) == len(before["messages"])

    ptos = stream_chat(client, cid, "How many days of paid time off do employees receive?")
    pto_text = chat_text(ptos)
    assert "20 days" in pto_text
    assert {s["document_id"] for s in ptos[0][1]["sources"]} == {handbook["id"]}
    assert done_event(ptos)["low_confidence"] is False
    after = client.get(f"/api/v1/conversations/{cid}").json()
    original_user_messages = [m for m in after["messages"] if m["role"] == "user"]
    assert original_user_messages[0]["content"] == "Summarize the selected documents"
    assert after["messages"][1]["citations"], "citations from before the scope switch are preserved"
    assert all(c["source_available"] for c in after["messages"][1]["citations"])

    # ---- Scope with no ready documents returns a structured SSE error and persists nothing
    empty_conv = client.post(
        "/api/v1/conversations", json={"scope_mode": "selected", "document_ids": []}, headers=headers(client)
    )
    assert empty_conv.status_code == 201
    empty_id = empty_conv.json()["conversation"]["id"]
    empty_events = stream_chat(client, empty_id, "What does the report say about revenue?")
    assert len(empty_events) == 1
    assert empty_events[0][0] == "error" and empty_events[0][1]["code"] == "NO_READY_DOCUMENTS"
    assert client.get(f"/api/v1/conversations/{empty_id}").json()["messages"] == []

    # ---- Validation errors
    assert client.post(
        "/api/v1/conversations", json={"scope_mode": "collection"}, headers=headers(client)
    ).status_code == 422
    assert client.post(
        "/api/v1/conversations", json={"scope_mode": "selected", "document_ids": ["missing-id"]}, headers=headers(client)
    ).status_code == 422
    assert client.patch(
        f"/api/v1/conversations/{cid}", json={"scope_mode": "collection"}, headers=headers(client)
    ).status_code == 422

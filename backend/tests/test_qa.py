from __future__ import annotations

from tests.utils import headers, make_pdf, new_client, register, upload_one


def test_qa_bank_generate_relabel_export_delete(client):
    user = new_client()
    register(user, "qa")
    pdf = make_pdf(
        [
            ("Helios Solar Project", "The Helios solar project budget is $42 million and it launched in June 2024."),
            ("Nimbus Wind Farm", "The Nimbus wind farm has 18 turbines and costs $18 million to operate."),
        ]
    )
    doc = upload_one(user, "qa-source.pdf", pdf)
    generated = user.post(
        "/api/v1/qa/generate",
        json={"document_ids": [doc["id"]], "style": "detailed", "max_items": 8},
        headers=headers(user),
    )
    assert generated.status_code == 201, generated.text
    bank = generated.json()["bank"]
    assert bank["total_items"] >= 1
    assert bank["items"] and bank["items"][0]["question"]

    listed = user.get("/api/v1/qa", headers=headers(user))
    assert listed.status_code == 200
    assert any(item["id"] == bank["id"] for item in listed.json()["banks"])

    detail = user.get(f"/api/v1/qa/{bank['id']}", headers=headers(user))
    assert detail.status_code == 200
    item_id = detail.json()["bank"]["items"][0]["id"]
    bookmarked = user.patch(
        f"/api/v1/qa/items/{item_id}",
        json={"bookmarked": True},
        headers=headers(user),
    )
    assert bookmarked.status_code == 200 and bookmarked.json()["item"]["bookmarked"] is True

    md = user.post(f"/api/v1/qa/{bank['id']}/export", json={"format": "md"}, headers=headers(user))
    assert md.status_code == 200 and "attachment" in md.headers["content-disposition"]
    pdf_export = user.post(f"/api/v1/qa/{bank['id']}/export", json={"format": "pdf"}, headers=headers(user))
    assert pdf_export.status_code == 200 and pdf_export.headers["content-type"].startswith("application/pdf")

    deleted = user.delete(f"/api/v1/qa/{bank['id']}", headers=headers(user))
    assert deleted.status_code == 200
    assert user.get(f"/api/v1/qa/{bank['id']}", headers=headers(user)).status_code == 404


def test_qa_style_and_quiz_from_bank(client):
    user = new_client()
    register(user, "qastyle")
    pdf = make_pdf(
        [
            ("Helios Solar Project", "The Helios solar project budget is $42 million and it launched in June 2024."),
            ("Nimbus Wind Farm", "The Nimbus wind farm has 18 turbines and costs $18 million to operate."),
        ]
    )
    doc = upload_one(user, "qa-style.pdf", pdf)
    generated = user.post(
        "/api/v1/qa/generate",
        json={"document_ids": [doc["id"]], "style": "short", "max_items": 6},
        headers=headers(user),
    )
    assert generated.status_code == 201, generated.text
    bank = generated.json()["bank"]
    assert bank["style"] == "short"
    assert bank["items"] and len(bank["items"][0]["answer"]) <= 160

    quiz = user.post(f"/api/v1/qa/{bank['id']}/quiz", headers=headers(user))
    assert quiz.status_code == 201, quiz.text
    attempt = quiz.json()
    assert attempt["total_questions"] == len(bank["items"])
    assert attempt["questions"] and attempt["questions"][0]["question_type"] == "short_answer"

    # Grade a correct answer from the bank to verify the generated quiz is functional.
    answers = {item["id"]: item["answer"] for item in bank["items"]}
    result = user.post(
        f"/api/v1/quiz/{attempt['quiz_id']}/submit",
        json={"answers": answers},
        headers=headers(user),
    )
    assert result.status_code == 200, result.text
    assert result.json()["score"] >= 1

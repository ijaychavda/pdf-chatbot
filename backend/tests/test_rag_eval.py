from __future__ import annotations

from types import SimpleNamespace

from app.core.db import SessionLocal
from app.models import Document, User
from app.services.rag_eval import EvalCase, evaluate_retrieval, load_cases, summarize_eval_results
from app.services.retrieval import retrieve
from tests.utils import make_pdf, new_client, register, upload_one


def _chunk(doc: str, content: str = ""):
    return SimpleNamespace(document_name=doc, document_title=doc, content=content)


def test_eval_metrics_recall_mrr_ndcg_and_refusal_accuracy():
    cases = [
        EvalCase(query="helios budget", expected_document="helios.pdf", expected_keywords=["42 million"]),
        EvalCase(query="nimbus turbines", expected_document="nimbus.pdf", expected_keywords=["18 turbines"]),
        EvalCase(query="who won the world cup?", should_refuse=True),
        EvalCase(query="missing doc", expected_document="absent.pdf"),
    ]
    rows = [
        (cases[0], [_chunk("nimbus.pdf"), _chunk("helios.pdf", "budget is $42 million")], True),
        (cases[1], [_chunk("nimbus.pdf", "18 turbines")], True),
        (cases[2], [], False),
        (cases[3], [_chunk("helios.pdf", "unrelated")], True),
    ]
    summary = summarize_eval_results(rows, k=5)
    assert summary["cases"] == 4
    assert summary["relevance_cases"] == 3
    assert summary["recall_at_k"] == round(2 / 3, 4)
    assert summary["mrr"] == round((1 / 2 + 1 / 1 + 0) / 3, 4)
    # nDCG@5: rank 2 → 1/log2(3); rank 1 → 1; miss → 0.
    import math

    expected_ndcg = round((1 / math.log2(3) + 1.0 + 0.0) / 3, 4)
    assert summary["ndcg_at_k"] == expected_ndcg
    assert summary["refusal_accuracy"] == 1.0  # refusal predicted on refusal case only


def test_load_cases_parses_jsonl(tmp_path):
    dataset = tmp_path / "eval.jsonl"
    dataset.write_text(
        '\n# comment\n'
        '{"query": "q1", "expected_document": "a.pdf", "expected_keywords": ["x"]}\n'
        '{"query": "q2", "should_refuse": true}\n',
        encoding="utf-8",
    )
    cases = load_cases(dataset)
    assert [case.query for case in cases] == ["q1", "q2"]
    assert cases[0].expected_keywords == ["x"]
    assert cases[1].should_refuse is True


def test_eval_retrieval_end_to_end_with_uploaded_documents(client):
    user = new_client()
    data = register(user, "eval-owner")
    helios = make_pdf(
        [
            (
                "Helios Budget",
                "The Helios solar project budget is $42 million and launched in June 2024. "
                "It produces 120 megawatts across three northern regions.",
            )
        ]
    )
    nimbus = make_pdf(
        [
            (
                "Nimbus Wind Farm",
                "The Nimbus wind farm has 18 turbines and costs $18 million to operate. "
                "It was completed in May 2023 and produces 90 megawatts of power.",
            )
        ]
    )
    upload_one(user, "helios.pdf", helios)
    upload_one(user, "nimbus.pdf", nimbus)
    cases = [
        EvalCase(query="Helios solar project budget", expected_document="helios.pdf", expected_keywords=["42 million"]),
        EvalCase(query="Nimbus wind farm turbines", expected_document="nimbus.pdf", expected_keywords=["18 turbines"]),
        EvalCase(query="Who won the 1998 football world cup?", should_refuse=True),
    ]
    with SessionLocal() as db:
        owner = db.query(User).filter(User.email == data["email"]).one()
        doc_ids = [row.id for row in db.query(Document).filter(Document.user_id == owner.id).all()]

        def run(case: EvalCase):
            result = retrieve(db, user_id=owner.id, query=case.query, document_ids=doc_ids, top_n=5)
            return result.chunks, result.sufficient_evidence

        summary = evaluate_retrieval(run, cases, k=5)
    assert summary["recall_at_k"] == 1.0
    assert summary["mrr"] == 1.0
    assert summary["refusal_accuracy"] == 1.0

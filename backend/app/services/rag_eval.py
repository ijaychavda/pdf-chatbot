"""Offline retrieval evaluation: golden-set queries scored with Recall@k, MRR and nDCG@k."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Iterable


@dataclass
class EvalCase:
    query: str
    expected_document: str | None = None
    expected_keywords: list[str] = field(default_factory=list)
    should_refuse: bool = False


def load_cases(path: str | Path) -> list[EvalCase]:
    """Load a JSONL dataset: {"query": ..., "expected_document": ..., "expected_keywords": [...], "should_refuse": false}."""
    cases: list[EvalCase] = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        raw = json.loads(line)
        cases.append(
            EvalCase(
                query=str(raw["query"]),
                expected_document=raw.get("expected_document"),
                expected_keywords=[str(keyword) for keyword in raw.get("expected_keywords", [])],
                should_refuse=bool(raw.get("should_refuse", False)),
            )
        )
    return cases


def is_relevant(chunk: Any, case: EvalCase) -> bool:
    doc_name = str(getattr(chunk, "document_name", "") or "").lower()
    doc_title = str(getattr(chunk, "document_title", "") or "").lower()
    content = str(getattr(chunk, "content", "") or "").lower()
    if case.expected_document:
        expected = case.expected_document.lower()
        if expected not in doc_name and expected not in doc_title:
            return False
    if case.expected_keywords and not any(keyword.lower() in content for keyword in case.expected_keywords):
        return False
    return bool(case.expected_document or case.expected_keywords)


def summarize_eval_results(rows: list[tuple[EvalCase, list[Any], bool]], k: int = 5) -> dict[str, Any]:
    """Score per-case retrieval outputs.

    ``rows`` contains ``(case, retrieved_chunks, sufficient_evidence)`` tuples. Relevance is
    binary per case (expected document + at least one expected keyword), so nDCG@k equals the
    rank-discounted first hit.
    """
    recall_total = 0.0
    mrr_total = 0.0
    ndcg_total = 0.0
    refusal_correct = 0
    relevance_cases = 0
    details: list[dict[str, Any]] = []
    for case, chunks, sufficient in rows:
        top = list(chunks[:k])
        first_rank = next((rank for rank, chunk in enumerate(top, start=1) if is_relevant(chunk, case)), None)
        predicted_refusal = not sufficient
        refusal_ok = predicted_refusal == case.should_refuse
        refusal_correct += int(refusal_ok)
        if not case.should_refuse and (case.expected_document or case.expected_keywords):
            relevance_cases += 1
            if first_rank is not None:
                recall_total += 1.0
                mrr_total += 1.0 / first_rank
                ndcg_total += 1.0 / math.log2(first_rank + 1)
        details.append(
            {
                "query": case.query,
                "should_refuse": case.should_refuse,
                "predicted_refusal": predicted_refusal,
                "refusal_ok": refusal_ok,
                "first_relevant_rank": first_rank,
                "top_documents": [str(getattr(chunk, "document_name", "") or "") for chunk in top],
            }
        )
    return {
        "k": k,
        "cases": len(rows),
        "relevance_cases": relevance_cases,
        "recall_at_k": round(recall_total / relevance_cases, 4) if relevance_cases else 0.0,
        "mrr": round(mrr_total / relevance_cases, 4) if relevance_cases else 0.0,
        "ndcg_at_k": round(ndcg_total / relevance_cases, 4) if relevance_cases else 0.0,
        "refusal_accuracy": round(refusal_correct / len(rows), 4) if rows else 0.0,
        "details": details,
    }


def evaluate_retrieval(
    retrieve_fn: Callable[[EvalCase], tuple[list[Any], bool]],
    cases: Iterable[EvalCase],
    k: int = 5,
) -> dict[str, Any]:
    rows = [(case, *retrieve_fn(case)) for case in cases]
    return summarize_eval_results(rows, k=k)

from __future__ import annotations

import random

from app.services.quiz_generator import SourceChunk, generate_quiz


def _chunk(text: str, title: str = "Tiny Doc") -> list[SourceChunk]:
    return [SourceChunk("doc-1", title, 1, None, text)]


def test_one_sentence_numeric_doc_yields_usable_questions():
    chunks = _chunk(
        "Nimbus Wind Farm operates 18 turbines and produces 90 megawatts of electricity for 12,000 homes."
    )

    mcqs = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="mcq", rng=random.Random(1)
    )
    assert len(mcqs) >= 3
    assert len({q["question"] for q in mcqs}) == len(mcqs)
    for q in mcqs:
        if q["question_type"] == "mcq":
            assert len(q["options"]) == 4
            assert len(set(q["options"].values())) == 4
            assert 0 <= q["correct_answer_index"] < 4

    mixed = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="mixed", rng=random.Random(2)
    )
    assert len(mixed) >= 3
    assert {"mcq", "true_false", "short_answer"} <= {q["question_type"] for q in mixed}


def test_month_year_dates_become_quiz_facts_without_duplicate_true_false_prompts():
    chunks = _chunk(
        "The Helios solar project has a $42 million budget and launched in June 2024."
    )

    questions = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="mcq", rng=random.Random(3)
    )
    assert len(questions) >= 3
    assert any(q.get("answer_text") == "June 2024" for q in questions)

    true_false = generate_quiz(
        chunks,
        question_count=5,
        difficulty="medium",
        question_type="true_false",
        rng=random.Random(4),
    )
    tf_prompts = [q["question"] for q in true_false if q["question_type"] == "true_false"]
    assert len(tf_prompts) == len(set(tf_prompts))


def test_no_number_tiny_document_generates_key_term_questions():
    chunks = _chunk("The Cedar Fund invests in small businesses across rural counties.")

    mcqs = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="mcq", rng=random.Random(5)
    )
    assert mcqs
    mcq = mcqs[0]
    assert mcq["question_type"] == "mcq"
    assert "Cedar Fund" in mcq["options"].values()
    assert mcq["options"][list(mcq["options"])[mcq["correct_answer_index"]]] == "Cedar Fund"

    short = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="short_answer", rng=random.Random(5)
    )
    assert short and short[0]["answer_text"] == "Cedar Fund"


def test_two_proper_nouns_in_tiny_document_support_mixed_quiz():
    chunks = _chunk(
        "Cedar Fund invests across rural counties. Nimbus Wind Farm operates throughout the region."
    )

    mixed = generate_quiz(
        chunks, question_count=5, difficulty="medium", question_type="mixed", rng=random.Random(6)
    )
    assert len(mixed) >= 2
    assert {q["question_type"] for q in mixed} >= {"mcq", "short_answer"}
    assert all(q["source_document"] == "Tiny Doc" for q in mixed)


def test_full_document_mixed_quiz_fills_requested_count():
    chunks = _chunk(
        "The Helios solar project was approved in March 2025 with a budget of $42 million. "
        "The plant produces 120 megawatts and reduces emissions by 35% each year. "
        "Construction delays and supply chain obligations must be managed by the contractor."
    )

    questions = generate_quiz(
        chunks, question_count=5, difficulty="mixed", question_type="mixed", rng=random.Random(7)
    )
    assert len(questions) == 5
    assert len({q["id"] for q in questions}) == 5

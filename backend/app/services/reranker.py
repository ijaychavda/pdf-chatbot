from __future__ import annotations

import logging
import threading
from typing import Any

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_model: Any = None
_model_name: str | None = None
_lock = threading.Lock()


def _get_cross_encoder(model_name: str) -> Any | None:
    global _model, _model_name
    with _lock:
        if _model is not None and _model_name == model_name:
            return _model
        try:
            from sentence_transformers import CrossEncoder  # type: ignore

            _model = CrossEncoder(model_name)
            _model_name = model_name
            return _model
        except Exception:
            logger.info("Optional cross-encoder reranker unavailable; skipping rerank stage.")
            return None


def rerank_chunks(query: str, chunks: list[Any], *, top_n: int | None = None) -> list[Any]:
    """Optional neural rerank stage between RRF fusion and final selection.

    Falls back to the input order when the optional model/dependency isn't available.
    """
    settings = get_settings()
    if not getattr(settings, "reranker_enabled", False) or not chunks:
        return chunks
    model_name = getattr(settings, "reranker_model", "") or "cross-encoder/ms-marco-MiniLM-L-6-v2"
    model = _get_cross_encoder(model_name)
    if model is None:
        return chunks
    try:
        pairs = [(query, getattr(chunk, "content", "")[:1800]) for chunk in chunks]
        scores = model.predict(pairs)
        ranked = sorted(zip(chunks, [float(s) for s in scores]), key=lambda item: item[1], reverse=True)
        ordered = []
        for chunk, score in ranked:
            chunk.rerank_score = round(score, 5)
            ordered.append(chunk)
        return ordered[:top_n] if top_n else ordered
    except Exception:
        logger.exception("Reranker failed; falling back to fused order")
        return chunks

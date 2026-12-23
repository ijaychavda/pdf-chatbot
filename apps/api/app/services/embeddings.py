from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from typing import Protocol

from app.core.config import get_settings
from app.services.text import STOPWORDS, stem

_WORD_RE = re.compile(r"[a-z0-9]+")


class Embedder(Protocol):
    model_id: str
    dim: int

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...

    def embed_query(self, text: str) -> list[float]: ...


def _normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vector))
    if norm <= 1e-12:
        return vector
    return [v / norm for v in vector]


def _fit_dim(vector: list[float], dim: int) -> list[float]:
    if len(vector) == dim:
        return _normalize(vector)
    if len(vector) > dim:
        return _normalize(vector[:dim])
    return _normalize(vector + [0.0] * (dim - len(vector)))


class LocalHashEmbedder:
    """Deterministic offline embedder: hashed word + char n-gram features.

    It is lexical by nature (BM25 complements it), requires no model download, and keeps local
    mode fully functional. Production deployments should configure a neural embedding provider.
    """

    model_id = "local-hash-v1"
    dim: int = 1536

    def __init__(self, dim: int = 1536) -> None:
        self.dim = dim

    def _features(self, text: str) -> Counter[str]:
        features: Counter[str] = Counter()
        words = [w for w in _WORD_RE.findall((text or "").lower()) if len(w) > 1 and w not in STOPWORDS]
        stemmed = [stem(w) for w in words]
        for token in stemmed:
            features[f"w:{token}"] += 1.0
            if len(token) > 4:
                padded = f"<{token}>"
                for i in range(len(padded) - 3):
                    features[f"c:{padded[i:i + 4]}"] += 0.3
        for a, b in zip(stemmed, stemmed[1:]):
            features[f"b:{a}_{b}"] += 0.7
        return features

    def _embed_one(self, text: str) -> list[float]:
        vector = [0.0] * self.dim
        for feature, count in self._features(text).items():
            digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
            value = int.from_bytes(digest, "big")
            index = value % self.dim
            sign = 1.0 if (value >> 63) & 1 else -1.0
            weight = 1.0 + math.log1p(count)
            vector[index] += sign * weight
        return _normalize(_fit_dim(vector, self.dim))

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed_one(text)


class ProviderEmbedder:
    """OpenAI-compatible embeddings adapter (OpenAI, Gemini, Ollama, vLLM, ...)."""

    def __init__(self) -> None:
        from openai import OpenAI

        settings = get_settings()
        self.dim = settings.embedding_dim
        self.model = settings.embedding_model
        self.model_id = f"provider:{self.model}:{self.dim}"
        base_url = settings.embedding_base_url or settings.llm_base_url
        api_key = settings.embedding_api_key or settings.llm_api_key
        self.client = OpenAI(api_key=api_key, base_url=base_url, timeout=60.0, max_retries=2)
        self._use_dimensions = True
        self._lock = __import__("threading").Lock()

    def _create(self, inputs: list[str]) -> list[list[float]]:
        kwargs: dict = {"model": self.model, "input": inputs}
        if self._use_dimensions:
            kwargs["dimensions"] = self.dim
        try:
            response = self.client.embeddings.create(**kwargs)
        except Exception as exc:  # Some compatible providers do not support `dimensions`.
            if self._use_dimensions and "dimension" in str(exc).lower():
                with self._lock:
                    self._use_dimensions = False
                kwargs.pop("dimensions", None)
                response = self.client.embeddings.create(**kwargs)
            else:
                raise
        ordered = sorted(response.data, key=lambda item: item.index)
        return [_fit_dim([float(v) for v in item.embedding], self.dim) for item in ordered]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        results: list[list[float]] = []
        batch_size = 48
        for start in range(0, len(texts), batch_size):
            batch = [t if t.strip() else "(empty)" for t in texts[start : start + batch_size]]
            results.extend(self._create(batch))
        return results

    def embed_query(self, text: str) -> list[float]:
        return self._create([text if text.strip() else "(empty)"])[0]


class LocalModelEmbedder:
    """Optional local neural embedder (sentence-transformers / ONNX), e.g. bge-small-en-v1.5.

    Requires the optional ``sentence-transformers`` package. get_embedder() falls back to
    LocalHashEmbedder automatically when the dependency or model is unavailable.
    """

    def __init__(self, model_name: str, dim: int) -> None:
        from sentence_transformers import SentenceTransformer  # type: ignore

        self._model = SentenceTransformer(model_name)
        self.model_id = f"local-model:{model_name}"
        self.dim = int(dim)

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        vectors = self._model.encode(list(texts), normalize_embeddings=True, convert_to_numpy=True)
        return [_fit_dim([float(v) for v in row], self.dim) for row in vectors]

    def embed_query(self, text: str) -> list[float]:
        vector = self._model.encode([text], normalize_embeddings=True, convert_to_numpy=True)[0]
        return _fit_dim([float(v) for v in vector], self.dim)


_embedder: Embedder | None = None


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        settings = get_settings()
        if settings.embedding_mode == "provider":
            _embedder = ProviderEmbedder()
        elif getattr(settings, "embedding_backend", "hash") == "local_model" and getattr(
            settings, "local_embedding_model", ""
        ):
            try:
                _embedder = LocalModelEmbedder(settings.local_embedding_model, settings.embedding_dim)
            except Exception:
                _embedder = LocalHashEmbedder(settings.embedding_dim)
        else:
            _embedder = LocalHashEmbedder(settings.embedding_dim)
    return _embedder


def reset_embedder() -> None:
    global _embedder
    _embedder = None


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b:
        return 0.0
    n = min(len(a), len(b))
    dot = sum(a[i] * b[i] for i in range(n))
    na = math.sqrt(sum(a[i] * a[i] for i in range(n)))
    nb = math.sqrt(sum(b[i] * b[i] for i in range(n)))
    if na <= 1e-12 or nb <= 1e-12:
        return 0.0
    return dot / (na * nb)

from __future__ import annotations

import base64
import io
import logging
import re
import shutil
from collections import Counter
from dataclasses import dataclass, field
from typing import Callable

from app.core.config import get_settings
from app.services.text import count_tokens, split_sentences

logger = logging.getLogger(__name__)


class PdfError(Exception):
    """Base class for ingestion-time PDF errors with user-safe messages."""


class PdfPasswordRequired(PdfError):
    def __init__(self, message: str = "This PDF is password-protected. Enter the password to unlock it."):
        super().__init__(message)


class PdfInvalidPassword(PdfError):
    def __init__(self, message: str = "That password didn't unlock the PDF. Please try again."):
        super().__init__(message)


class PdfLimitExceeded(PdfError):
    pass


class PdfOcrRequired(PdfError):
    pass


class PdfParseError(PdfError):
    pass


@dataclass
class TextBlock:
    page_number: int
    text: str
    section_title: str | None = None
    is_heading: bool = False
    bbox: list[float] | None = None


@dataclass
class ParsedPage:
    page_number: int
    blocks: list[TextBlock] = field(default_factory=list)
    text: str = ""
    needs_ocr: bool = False
    ocr_applied: bool = False


@dataclass
class ParsedDocument:
    page_count: int
    pages: list[ParsedPage]
    is_scanned: bool
    ocr_pages: int
    skipped_ocr_pages: list[int] = field(default_factory=list)


@dataclass
class ChunkDraft:
    chunk_index: int
    page_number: int
    section_title: str | None
    content: str
    token_count: int
    bbox_json: dict | None = None


def inspect_pdf(data: bytes) -> dict:
    """Return lightweight metadata used during upload validation."""
    import pymupdf as fitz

    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise PdfParseError("This file could not be opened as a PDF.") from exc
    try:
        requires_password = bool(doc.needs_pass)
        title = ""
        if not requires_password:
            try:
                raw_title = (doc.metadata or {}).get("title") or ""
                title = re.sub(r"\s+", " ", str(raw_title)).strip()[:240]
            except Exception:
                title = ""
        return {
            "page_count": doc.page_count,
            "requires_password": requires_password,
            "title": title,
        }
    finally:
        doc.close()


def _normalize_span_text(text: str) -> str:
    text = text.replace("\u00ad", "")
    text = re.sub(r"-\s*\n\s*", "", text)  # join words hyphenated across lines
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def _extract_page_blocks(page, page_number: int, body_size: float) -> list[TextBlock]:
    blocks: list[TextBlock] = []
    raw = page.get_text("dict", sort=True)
    for block in raw.get("blocks", []):
        if block.get("type") != 0:
            continue
        lines: list[str] = []
        max_size = 0.0
        bold_chars = 0
        total_chars = 0
        for line in block.get("lines", []):
            line_text = ""
            for span in line.get("spans", []):
                chunk = span.get("text", "")
                line_text += chunk
                size = float(span.get("size", body_size))
                max_size = max(max_size, size)
                flags = int(span.get("flags", 0))
                if flags & 16 or "bold" in str(span.get("font", "")).lower():
                    bold_chars += len(chunk)
                total_chars += len(chunk)
            line_text = line_text.strip()
            if line_text:
                lines.append(line_text)
        text = _normalize_span_text("\n".join(lines))
        if not text:
            continue
        compact = re.sub(r"\s+", " ", text).strip()
        bbox = [round(float(v), 2) for v in block.get("bbox", [0, 0, 0, 0])]
        is_heading = False
        if len(compact) <= 120 and not compact.endswith(".") and len(compact.split()) <= 16:
            if max_size >= body_size * 1.16:
                is_heading = True
            elif total_chars and bold_chars / total_chars >= 0.7 and max_size >= body_size * 1.02 and len(compact) <= 90:
                is_heading = True
        blocks.append(
            TextBlock(
                page_number=page_number,
                text=compact,
                is_heading=is_heading,
                bbox=bbox,
            )
        )
    return blocks


def _table_to_markdown(rows: list[list[str | None]]) -> str:
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    normalized = [[(c or "").replace("\n", " ").strip() for c in r] + [""] * (width - len(r)) for r in rows]
    header = normalized[0]
    body = normalized[1:] if len(normalized) > 1 else []
    lines = ["| " + " | ".join(c or " " for c in header) + " |", "| " + " | ".join("---" for _ in header) + " |"]
    for row in body:
        lines.append("| " + " | ".join(c or " " for c in row) + " |")
    return "\n".join(lines)


def _extract_page_tables(page) -> list[tuple[str, list[float]]]:
    tables_out: list[tuple[str, list[float]]] = []
    try:
        # Default line-based detection only finds ruled tables; skip the
        # expensive layout pass on pages that contain no vector drawings.
        if not page.get_drawings():
            return tables_out
        finder = page.find_tables()
        for table in getattr(finder, "tables", []):
            try:
                rows = table.extract()
                markdown = _table_to_markdown(rows)
                if markdown:
                    tables_out.append((markdown, [round(float(v), 2) for v in table.bbox]))
            except Exception:
                continue
    except Exception:
        return tables_out
    return tables_out


def _compute_body_size(doc) -> float:
    sizes: Counter[float] = Counter()
    sample_pages = min(doc.page_count, 12)
    for index in range(sample_pages):
        try:
            data = doc[index].get_text("dict")
        except Exception:
            continue
        for block in data.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    n = len(span.get("text", "").strip())
                    if n:
                        sizes[round(float(span.get("size", 10)), 1)] += n
    if not sizes:
        return 10.0
    # Weighted median by character count.
    total = sum(sizes.values())
    running = 0
    for size, count in sorted(sizes.items()):
        running += count
        if running >= total * 0.5:
            return size
    return 10.0


def _tesseract_available() -> bool:
    try:
        import pytesseract  # noqa: F401
    except Exception:
        return False
    return shutil.which("tesseract") is not None


def ocr_available() -> bool:
    """True when scanned PDFs can actually be OCR'd by Tesseract or a configured vision model."""
    return _tesseract_available() or get_settings().ocr_provider_enabled


def _ocr_page(page) -> str:
    """OCR a rendered page using Tesseract locally or a configured vision model."""
    settings = get_settings()
    pixmap = page.get_pixmap(dpi=200, alpha=False)
    png_bytes = pixmap.tobytes("png")
    if _tesseract_available():
        import pytesseract
        from PIL import Image

        image = Image.open(io.BytesIO(png_bytes))
        return pytesseract.image_to_string(image).strip()
    if settings.ocr_provider_enabled:
        from openai import OpenAI

        base = settings.ocr_base_url or settings.llm_base_url or settings.embedding_base_url
        key = settings.ocr_api_key or settings.llm_api_key or settings.embedding_api_key
        client = OpenAI(api_key=key, base_url=base, timeout=90.0, max_retries=1)
        encoded = base64.b64encode(png_bytes).decode("ascii")
        response = client.chat.completions.create(
            model=settings.ocr_model,
            messages=[
                {
                    "role": "system",
                    "content": "Transcribe every piece of text on this document page accurately. Preserve headings, lists, and tables as plain text. Output only the transcribed text.",
                },
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Transcribe this page."},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{encoded}"}},
                    ],
                },
            ],
            temperature=0.0,
        )
        return (response.choices[0].message.content or "").strip()
    raise PdfOcrRequired(
        "This PDF looks like a scanned document, and no OCR engine is available. "
        "Install Tesseract (and pytesseract) or configure OCR_MODEL with a vision-capable provider, then retry."
    )


def _ocr_blocks(text: str, page_number: int) -> list[TextBlock]:
    blocks: list[TextBlock] = []
    for para in re.split(r"\n\s*\n", text or ""):
        compact = re.sub(r"\s+", " ", para).strip()
        if compact:
            blocks.append(TextBlock(page_number=page_number, text=compact))
    return blocks


def parse_pdf(
    data: bytes,
    *,
    password: str | None = None,
    progress_callback: Callable[[str, int], None] | None = None,
    max_pages: int | None = None,
) -> ParsedDocument:
    """Extract layout-aware text and tables, falling back to OCR for scanned pages."""
    import pymupdf as fitz

    settings = get_settings()
    page_limit = int(max_pages) if max_pages is not None else int(settings.max_pages)
    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise PdfParseError("This file could not be opened as a PDF.") from exc

    try:
        if doc.needs_pass:
            if not password:
                raise PdfPasswordRequired()
            if doc.authenticate(password) <= 0:
                raise PdfInvalidPassword()
        if doc.page_count == 0:
            raise PdfParseError("This PDF has no pages.")
        if doc.page_count > page_limit:
            raise PdfLimitExceeded(
                f"This PDF has {doc.page_count} pages, above the {page_limit}-page limit."
            )

        body_size = _compute_body_size(doc)
        current_section: str | None = None
        pages: list[ParsedPage] = []

        for index in range(doc.page_count):
            page = doc[index]
            page_number = index + 1
            blocks = _extract_page_blocks(page, page_number, body_size)
            for block in blocks:
                if block.is_heading:
                    block.section_title = block.text
                    current_section = block.text
                else:
                    block.section_title = current_section

            raw_text_len = sum(len(b.text) for b in blocks if not b.is_heading)
            image_count = len(page.get_images(full=True))
            needs_ocr = raw_text_len < 25 and image_count > 0

            tables = _extract_page_tables(page)
            for table_md, bbox in tables:
                blocks.append(
                    TextBlock(
                        page_number=page_number,
                        text=table_md,
                        section_title=current_section,
                        is_heading=False,
                        bbox=bbox,
                    )
                )
            pages.append(ParsedPage(page_number=page_number, blocks=blocks, needs_ocr=needs_ocr))
            if progress_callback:
                pct = 10 + int((index + 1) / doc.page_count * 35)
                progress_callback("parsing", pct)

        ocr_candidates = [p for p in pages if p.needs_ocr]
        total_text = sum(len(b.text) for p in pages for b in p.blocks if not b.is_heading)
        significant_ocr_need = bool(ocr_candidates) and (
            len(ocr_candidates) / max(1, doc.page_count) >= 0.25 or total_text < 150 * doc.page_count * 0.2
        )

        ocr_pages = 0
        skipped: list[int] = []
        tesseract_ok = _tesseract_available()
        ocr_ok = tesseract_ok or settings.ocr_provider_enabled
        if ocr_candidates:
            if not ocr_ok:
                if significant_ocr_need:
                    raise PdfOcrRequired(
                        "This PDF appears to be scanned (image-only pages) and no OCR engine is configured. "
                        "Install Tesseract (and pytesseract) or set OCR_MODEL to a vision-capable model, then retry."
                    )
                skipped = [p.page_number for p in ocr_candidates]
            else:
                for candidate in ocr_candidates:
                    if not tesseract_ok and ocr_pages >= 30:
                        skipped.append(candidate.page_number)
                        continue
                    if progress_callback:
                        progress_callback("ocr", 48)
                    ocr_text = _ocr_page(doc[candidate.page_number - 1])
                    if ocr_text:
                        candidate.ocr_applied = True
                        candidate.blocks = _ocr_blocks(ocr_text, candidate.page_number)
                        candidate.text = ocr_text
                        ocr_pages += 1
                    else:
                        skipped.append(candidate.page_number)
                    # Mark page processed so the next page continues under current section.
                    if progress_callback:
                        pct = 48 + int(ocr_pages / max(1, len(ocr_candidates)) * 12)
                        progress_callback("ocr", pct)

        for page in pages:
            if page.ocr_applied:
                continue
            parts: list[str] = []
            for block in page.blocks:
                if block.is_heading:
                    parts.append(f"## {block.text}")
                else:
                    parts.append(block.text)
            page.text = "\n\n".join(parts)

        is_scanned = bool(ocr_candidates) and (
            len(ocr_candidates) / max(1, doc.page_count) >= 0.4 or total_text < 120 * doc.page_count
        )
        if not any(p.blocks for p in pages):
            raise PdfParseError("No readable text could be extracted from this PDF.")

        return ParsedDocument(
            page_count=doc.page_count,
            pages=pages,
            is_scanned=is_scanned,
            ocr_pages=ocr_pages,
            skipped_ocr_pages=skipped,
        )
    finally:
        doc.close()


def _tail_overlap(text: str, overlap_tokens: int) -> str:
    overlap_chars = max(0, overlap_tokens * 4)
    if not text or overlap_chars <= 0:
        return ""
    tail = text[-overlap_chars:]
    space = tail.find(" ")
    if space > 0:
        tail = tail[space + 1 :]
    return tail.strip()


def chunk_document(parsed: ParsedDocument) -> list[ChunkDraft]:
    """Structure-aware chunking: respect page / section boundaries, keep tables intact."""
    settings = get_settings()
    target_chars = settings.chunk_target_tokens * 4
    soft_min_chars = int(target_chars * 0.55)
    overlap_tokens = settings.chunk_overlap_tokens

    # Build coherent segments grouped by (page, section), paragraphs kept whole where possible.
    groups: list[tuple[int, str | None, list[tuple[str, list[float] | None]]]] = []
    for page in parsed.pages:
        current_section: str | None = None
        current_group: list[tuple[str, list[float] | None]] = []
        group_section: str | None = None

        def flush() -> None:
            nonlocal current_group, group_section
            if current_group:
                groups.append((page.page_number, group_section, current_group))
            current_group = []

        for block in page.blocks:
            if block.is_heading:
                flush()
                current_section = block.text.strip() or current_section
                group_section = current_section
                continue
            if not block.text.strip():
                continue
            section_for_block = block.section_title or current_section
            if current_group and section_for_block != group_section:
                flush()
            if not current_group:
                group_section = section_for_block
            current_group.append((block.text.strip(), block.bbox))
        flush()

    chunks: list[ChunkDraft] = []
    for page_number, section_title, paragraphs in groups:
        buffer: list[str] = []
        buffer_len = 0
        buffer_bboxes: list[list[float]] = []

        def emit() -> None:
            nonlocal buffer, buffer_len, buffer_bboxes
            if not buffer:
                return
            content = "\n\n".join(buffer).strip()
            if content:
                chunks.append(
                    ChunkDraft(
                        chunk_index=len(chunks),
                        page_number=page_number,
                        section_title=section_title,
                        content=content,
                        token_count=count_tokens(content),
                        bbox_json={"boxes": buffer_bboxes[:16]} if buffer_bboxes else None,
                    )
                )
            buffer, buffer_len, buffer_bboxes = [], 0, []

        def append_piece(piece: str, bbox: list[float] | None, *, is_overlap: bool = False) -> None:
            nonlocal buffer_len
            buffer.append(piece)
            buffer_len += len(piece) + 2
            if bbox and not is_overlap:
                buffer_bboxes.append(bbox)

        queue: list[tuple[str, list[float] | None]] = []
        for text, bbox in paragraphs:
            is_table = text.lstrip().startswith("|") and "\n|" in text
            if len(text) > target_chars and not is_table:
                queue.extend((sentence, bbox) for sentence in split_sentences(text))
            else:
                queue.append((text, bbox))

        for piece, bbox in queue:
            if buffer and buffer_len + len(piece) > target_chars:
                # If the current buffer is tiny, keep filling; otherwise emit a full chunk.
                if buffer_len >= soft_min_chars:
                    previous_content = "\n\n".join(buffer)
                    emit()
                    overlap = _tail_overlap(previous_content, overlap_tokens)
                    if overlap:
                        append_piece(overlap, None, is_overlap=True)
            if len(piece) > target_chars:
                # Oversized table or paragraph: split by size while preserving as much structure as possible.
                remaining = piece
                while remaining:
                    capacity = target_chars - buffer_len
                    if capacity < target_chars * 0.25 and buffer:
                        previous_content = "\n\n".join(buffer)
                        emit()
                        overlap = _tail_overlap(previous_content, overlap_tokens)
                        if overlap:
                            append_piece(overlap, None, is_overlap=True)
                        capacity = target_chars - buffer_len
                    take = max(400, capacity)
                    cut = remaining[:take]
                    if len(remaining) > take:
                        last_break = max(cut.rfind("\n"), cut.rfind(" "))
                        if last_break > take * 0.5:
                            cut = cut[:last_break]
                    append_piece(cut.strip(), bbox)
                    remaining = remaining[len(cut) :].strip()
                    if remaining:
                        emit()
                continue
            append_piece(piece, bbox)
        emit()

    return chunks

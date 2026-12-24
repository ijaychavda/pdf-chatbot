"""Pluggable multi-format document parsers (PDF, DOCX, PPTX, TXT, MD, CSV, XLSX)."""

from __future__ import annotations

import csv
import io
import logging
import math
import re
import zipfile
from pathlib import Path
from typing import Callable
from xml.etree import ElementTree as ET

from app.services.pdf_parser import (
    ParsedDocument,
    ParsedPage,
    PdfError,
    PdfParseError,
    TextBlock,
    inspect_pdf,
    parse_pdf,
)

logger = logging.getLogger(__name__)

PDF_EXTENSIONS = {".pdf"}
ZIP_BASED_EXTENSIONS = {".docx", ".pptx", ".xlsx"}
TEXT_EXTENSIONS = {".txt", ".md", ".csv"}
SUPPORTED_EXTENSIONS = PDF_EXTENSIONS | ZIP_BASED_EXTENSIONS | TEXT_EXTENSIONS

MIME_BY_EXTENSION = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
}
ALLOWED_CONTENT_TYPES = {
    "",
    "application/octet-stream",
    "application/pdf",
    "application/x-pdf",
    "text/plain",
    "text/markdown",
    "text/csv",
    "text/x-markdown",
    "application/csv",
    *MIME_BY_EXTENSION.values(),
}
MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024


def extension_of(filename: str | None) -> str:
    return Path(filename or "").suffix.lower()


def detect_extension(filename: str | None, content_type: str | None = None) -> str:
    ext = extension_of(filename)
    if ext in SUPPORTED_EXTENSIONS:
        return ext
    ctype = (content_type or "").split(";")[0].strip().lower()
    for candidate, mime in MIME_BY_EXTENSION.items():
        if mime == ctype:
            return candidate
    return ext


def validate_magic(ext: str, data: bytes) -> None:
    if ext == ".pdf":
        if b"%PDF-" not in data[:1024]:
            raise PdfParseError("This file isn't a valid PDF (missing the %PDF header).")
        return
    if ext in ZIP_BASED_EXTENSIONS:
        if data[:4] != b"PK\x03\x04":
            raise PdfParseError(f"This {ext[1:].upper()} file is malformed (invalid ZIP container).")
        return
    if ext in TEXT_EXTENSIONS:
        sample = data[:4096]
        if b"\x00" in sample:
            raise PdfParseError("This text file appears to contain binary data.")
        try:
            sample.decode("utf-8")
        except UnicodeDecodeError:
            try:
                sample.decode("latin-1")
            except Exception as exc:  # pragma: no cover
                raise PdfParseError("This text file could not be decoded.") from exc
        return
    raise PdfParseError("Unsupported file type. Supported formats: PDF, DOCX, PPTX, TXT, MD, CSV, XLSX.")


def _decode_text(data: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def _estimate_pages(text: str) -> int:
    # Form feeds create explicit pages, so count them as well as the length estimate.
    return max(1, int(math.ceil(len(text) / 3000)), text.count("\f") + 1)


def _split_into_pages(text: str) -> list[str]:
    if "\f" in text:
        return [part for part in text.split("\f")]
    return [text]


def _plain_text_parsed(text: str, *, markdown: bool = False, max_pages: int | None = None) -> ParsedDocument:
    page_texts = _split_into_pages(text)
    if max_pages is not None and len(page_texts) > max_pages:
        raise PdfParseError(f"This document exceeds the {max_pages}-page limit for your plan.")
    pages: list[ParsedPage] = []
    for idx, page_text in enumerate(page_texts, start=1):
        blocks: list[TextBlock] = []
        current_section: str | None = None
        for raw_para in re.split(r"\n\s*\n", page_text):
            para = raw_para.strip()
            if not para:
                continue
            is_heading = False
            heading_text = para
            if markdown:
                lines = [ln for ln in para.splitlines() if ln.strip()]
                if len(lines) == 1 and re.match(r"^#{1,6}\s+", lines[0]):
                    is_heading = True
                    heading_text = re.sub(r"^#{1,6}\s+", "", lines[0]).strip()
                else:
                    lines = [re.sub(r"^#{1,6}\s+", "", ln).strip() for ln in lines]
                    para = " ".join(lines)
            if is_heading:
                current_section = heading_text
                blocks.append(TextBlock(page_number=idx, text=heading_text, is_heading=True, section_title=heading_text))
            else:
                blocks.append(TextBlock(page_number=idx, text=para, section_title=current_section))
        if not blocks and page_text.strip():
            blocks.append(TextBlock(page_number=idx, text=page_text.strip()))
        pages.append(ParsedPage(page_number=idx, blocks=blocks))
    for page in pages:
        page.text = "\n\n".join(
            (f"## {b.text}" if b.is_heading else b.text) for b in page.blocks
        )
    if not any(p.blocks for p in pages):
        raise PdfParseError("No readable text could be extracted from this file.")
    return ParsedDocument(page_count=len(pages), pages=pages, is_scanned=False, ocr_pages=0)


def _csv_parsed(data: bytes, *, max_pages: int | None = None) -> ParsedDocument:
    text = _decode_text(data)
    try:
        dialect = csv.Sniffer().sniff(text[:2048], delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(io.StringIO(text), dialect)
    rows = [row for row in reader if any(cell.strip() for cell in row)]
    if not rows:
        raise PdfParseError("This CSV file is empty.")
    header = [cell.strip() for cell in rows[0]]
    lines: list[str] = []
    for row in rows[1:]:
        pairs = []
        for col, cell in enumerate(row):
            value = cell.strip()
            if not value:
                continue
            label = header[col] if col < len(header) and header[col] else f"Column {col + 1}"
            pairs.append(f"{label}: {value}")
        if pairs:
            lines.append("; ".join(pairs) + ".")
    if not lines:
        # Header-only CSV: emit the header row as content.
        lines = [" | ".join(header)]
    body = "\n\n".join(lines)
    parsed = _plain_text_parsed(body, max_pages=max_pages)
    for page in parsed.pages:
        for block in page.blocks:
            block.section_title = "CSV Data"
            break
    return parsed


def _safe_zip(data: bytes) -> zipfile.ZipFile:
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise PdfParseError("This file could not be opened (invalid ZIP container).") from exc
    total = sum(info.file_size for info in zf.infolist())
    # Bound decompression relative to the compressed file as well as an absolute cap.
    limit = min(MAX_UNCOMPRESSED_BYTES, max(len(data) * 20, 10 * 1024 * 1024))
    if total > limit or len(zf.infolist()) > 10_000:
        zf.close()
        raise PdfParseError("This document is too large after decompression.")
    return zf


def _read_xml(zf: zipfile.ZipFile, name: str) -> ET.Element | None:
    try:
        raw = zf.read(name)
    except KeyError:
        return None
    try:
        return ET.fromstring(raw)
    except ET.ParseError:
        return None


def _docx_parsed(data: bytes, *, max_pages: int | None = None) -> ParsedDocument:
    with _safe_zip(data) as zf:
        root = _read_xml(zf, "word/document.xml")
    if root is None:
        raise PdfParseError("This DOCX file has no readable document body.")
    W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    paragraphs: list[tuple[bool, str]] = []
    for para in root.iter(f"{W}p"):
        texts: list[str] = []
        for t in para.iter(f"{W}t"):
            if t.text:
                texts.append(t.text)
        text = re.sub(r"\s+", " ", "".join(texts)).strip()
        if not text:
            continue
        style = ""
        ppr = para.find(f"{W}pPr")
        if ppr is not None:
            pstyle = ppr.find(f"{W}pStyle")
            if pstyle is not None:
                style = pstyle.get(f"{W}val") or ""
        is_heading = bool(re.match(r"(?i)heading|title", style)) or (len(text) <= 90 and not text.endswith((".", "!", "?")) and style != "")
        paragraphs.append((is_heading, text))
    if not paragraphs:
        raise PdfParseError("No readable text could be extracted from this DOCX file.")
    full_text = "\n\n".join(text for _, text in paragraphs)
    page_count = max(1, int(math.ceil(len(full_text) / 3000)))
    if max_pages is not None and page_count > max_pages:
        raise PdfParseError(f"This document exceeds the {max_pages}-page limit for your plan.")
    pages: list[ParsedPage] = []
    per_page = max(1, int(math.ceil(len(paragraphs) / page_count)))
    for p_idx in range(page_count):
        chunk = paragraphs[p_idx * per_page : (p_idx + 1) * per_page]
        blocks: list[TextBlock] = []
        section: str | None = None
        for is_heading, text in chunk:
            if is_heading:
                section = text
                blocks.append(TextBlock(page_number=p_idx + 1, text=text, is_heading=True, section_title=text))
            else:
                blocks.append(TextBlock(page_number=p_idx + 1, text=text, section_title=section))
        if blocks:
            pages.append(ParsedPage(page_number=p_idx + 1, blocks=blocks))
    if not pages:
        pages = [ParsedPage(page_number=1, blocks=[TextBlock(page_number=1, text=full_text)])]
    for page in pages:
        page.text = "\n\n".join((f"## {b.text}" if b.is_heading else b.text) for b in page.blocks)
    return ParsedDocument(page_count=len(pages), pages=pages, is_scanned=False, ocr_pages=0)


def _pptx_parsed(data: bytes, *, max_pages: int | None = None) -> ParsedDocument:
    with _safe_zip(data) as zf:
        slide_names = sorted(
            (n for n in zf.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
            key=lambda n: int(re.search(r"slide(\d+)\.xml", n).group(1)),  # type: ignore[union-attr]
        )
        if not slide_names:
            raise PdfParseError("No slides could be found in this PPTX file.")
        if max_pages is not None and len(slide_names) > max_pages:
            raise PdfParseError(f"This document exceeds the {max_pages}-page limit for your plan.")
        pages: list[ParsedPage] = []
        A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
        for idx, name in enumerate(slide_names, start=1):
            root = _read_xml(zf, name)
            if root is None:
                continue
            blocks: list[TextBlock] = []
            seen: list[str] = []
            for para in root.iter(f"{A}p"):
                text = " ".join(t.text or "" for t in para.iter(f"{A}t")).strip()
                text = re.sub(r"\s+", " ", text)
                if text and text not in seen:
                    seen.append(text)
                    blocks.append(TextBlock(page_number=idx, text=text))
            if blocks:
                blocks[0].is_heading = True
                blocks[0].section_title = blocks[0].text
                for block in blocks[1:]:
                    block.section_title = blocks[0].text
                page = ParsedPage(page_number=idx, blocks=blocks)
                page.text = "\n\n".join((f"## {b.text}" if b.is_heading else b.text) for b in blocks)
                pages.append(page)
    if not pages:
        raise PdfParseError("No readable text could be extracted from this PPTX file.")
    return ParsedDocument(page_count=len(pages), pages=pages, is_scanned=False, ocr_pages=0)


def _xlsx_parsed(data: bytes, *, max_pages: int | None = None) -> ParsedDocument:
    with _safe_zip(data) as zf:
        shared: list[str] = []
        ss_root = _read_xml(zf, "xl/sharedStrings.xml")
        if ss_root is not None:
            ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
            for si in ss_root.iter(f"{ns}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{ns}t")))
        sheet_names = sorted(
            (n for n in zf.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)),
            key=lambda n: int(re.search(r"sheet(\d+)\.xml", n).group(1)),  # type: ignore[union-attr]
        )
        if not sheet_names:
            raise PdfParseError("No sheets could be found in this XLSX file.")
        if max_pages is not None and len(sheet_names) > max_pages:
            raise PdfParseError(f"This document exceeds the {max_pages}-page limit for your plan.")
        pages: list[ParsedPage] = []
        ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
        for idx, name in enumerate(sheet_names, start=1):
            root = _read_xml(zf, name)
            if root is None:
                continue
            rows: list[list[str]] = []
            for row in root.iter(f"{ns}row"):
                values: list[str] = []
                for cell in row.iter(f"{ns}c"):
                    ctype = cell.get("t")
                    v = cell.find(f"{ns}v")
                    inline = cell.find(f"{ns}is")
                    if ctype == "s" and v is not None and v.text and v.text.isdigit():
                        pos = int(v.text)
                        values.append(shared[pos] if pos < len(shared) else "")
                    elif ctype == "inlineStr" and inline is not None:
                        values.append("".join(t.text or "" for t in inline.iter(f"{ns}t")))
                    elif v is not None and v.text:
                        values.append(v.text)
                    else:
                        values.append("")
                if any(cell.strip() for cell in values):
                    rows.append([cell.strip() for cell in values])
            if not rows:
                continue
            header = rows[0]
            lines: list[str] = []
            for row in rows[1:] or [header]:
                pairs = []
                for col, value in enumerate(row):
                    if not value:
                        continue
                    label = header[col] if col < len(header) and header[col] and row is not header else ""
                    pairs.append(f"{label}: {value}" if label else value)
                if pairs:
                    lines.append("; ".join(pairs) + ".")
            blocks = [TextBlock(page_number=idx, text=line, section_title=f"Sheet {idx}") for line in lines[:400]]
            if blocks:
                page = ParsedPage(page_number=idx, blocks=blocks)
                page.text = "\n\n".join(b.text for b in blocks)
                pages.append(page)
    if not pages:
        raise PdfParseError("No readable data could be extracted from this XLSX file.")
    return ParsedDocument(page_count=len(pages), pages=pages, is_scanned=False, ocr_pages=0)


def parse_file(
    data: bytes,
    *,
    filename: str | None,
    password: str | None = None,
    progress_callback: Callable[[str, int], None] | None = None,
    max_pages: int | None = None,
) -> ParsedDocument:
    ext = extension_of(filename)
    if ext == ".pdf" or (not ext and b"%PDF-" in data[:1024]):
        return parse_pdf(
            data,
            password=password,
            progress_callback=progress_callback,
            max_pages=max_pages,
        )
    if ext not in SUPPORTED_EXTENSIONS:
        raise PdfParseError(
            "Unsupported file type. Supported formats: PDF, DOCX, PPTX, TXT, MD, CSV, XLSX."
        )
    validate_magic(ext, data)
    if progress_callback:
        progress_callback("parsing", 30)
    if ext in {".txt", ".md"}:
        parsed = _plain_text_parsed(_decode_text(data), markdown=(ext == ".md"), max_pages=max_pages)
    elif ext == ".csv":
        parsed = _csv_parsed(data, max_pages=max_pages)
    elif ext == ".docx":
        parsed = _docx_parsed(data, max_pages=max_pages)
    elif ext == ".pptx":
        parsed = _pptx_parsed(data, max_pages=max_pages)
    else:
        parsed = _xlsx_parsed(data, max_pages=max_pages)
    if max_pages is not None and parsed.page_count > max_pages:
        raise PdfParseError(f"This document exceeds the {max_pages}-page limit for your plan.")
    if progress_callback:
        progress_callback("parsing", 45)
    return parsed


def inspect_file(data: bytes, *, filename: str | None) -> dict:
    """Lightweight metadata for upload validation across supported formats."""
    ext = extension_of(filename)
    if ext == ".pdf" or (not ext and b"%PDF-" in data[:1024]):
        return inspect_pdf(data)
    if ext not in SUPPORTED_EXTENSIONS:
        raise PdfParseError(
            "Unsupported file type. Supported formats: PDF, DOCX, PPTX, TXT, MD, CSV, XLSX."
        )
    validate_magic(ext, data)
    title = re.sub(r"[_]+", " ", Path(filename or "").stem).strip()
    page_count = 1
    try:
        if ext == ".pptx":
            with _safe_zip(data) as zf:
                page_count = max(1, len([n for n in zf.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]))
        elif ext == ".xlsx":
            with _safe_zip(data) as zf:
                page_count = max(1, len([n for n in zf.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)]))
        elif ext == ".docx":
            # Avoid a full XML parse in the upload request; page count is computed during ingestion.
            page_count = 1
        else:
            text = _decode_text(data)
            page_count = _estimate_pages(text)
    except PdfParseError:
        raise
    except Exception:
        page_count = 1
    return {"page_count": page_count, "requires_password": False, "title": title[:240]}

"use client";

import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Highlighter,
  Loader2,
  RotateCcw,
  Search,
  TriangleAlert,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/format";
import { fetchDocumentFile, highlightTextItem, textContentContains, tokenizeSnippet } from "@/lib/pdf";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export interface ViewerDocument {
  id: string;
  title: string;
}

export interface PdfHighlight {
  documentId: string;
  page: number;
  snippet: string;
  nonce: number;
  bbox?: { boxes?: number[][]; rects?: number[][]; bbox?: number[]; page_width?: number; page_height?: number } | null;
}

export interface PdfViewerProps {
  documents: ViewerDocument[];
  activeDocumentId: string | null;
  onActiveDocumentChange?: (documentId: string) => void;
  highlight?: PdfHighlight | null;
  className?: string;
}

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.6;

export function PdfViewerInner({
  documents,
  activeDocumentId,
  onActiveDocumentChange,
  highlight = null,
  className,
}: PdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const searchSeq = useRef(0);

  const [containerWidth, setContainerWidth] = useState(0);
  const [fileData, setFileData] = useState<ArrayBuffer | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [pageDims, setPageDims] = useState<{ width: number; height: number } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [hits, setHits] = useState<number[]>([]);
  const [hitIndex, setHitIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeDoc = documents.find((doc) => doc.id === activeDocumentId) ?? null;

  // Measure available width for fit-to-width rendering.
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const measure = () => {
      const width = node.clientWidth;
      if (width > 0) setContainerWidth(width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Load the PDF bytes whenever the active document changes.
  useEffect(() => {
    pdfRef.current = null;
    setFileData(null);
    setFileError(null);
    setNumPages(0);
    setPageDims(null);
    setPageNumber(1);
    setPageInput("1");
    setZoom(1);
    setSearchOpen(false);
    setSearchInput("");
    setSearchQuery("");
    setHits([]);
    setHitIndex(0);
    setSearching(false);
    scrollRef.current?.scrollTo({ top: 0 });
    if (!activeDocumentId) {
      setLoadingFile(false);
      return;
    }
    const controller = new AbortController();
    setLoadingFile(true);
    fetchDocumentFile(activeDocumentId, controller.signal)
      .then((buffer) => {
        if (controller.signal.aborted) return;
        setFileData(buffer);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setFileError(error instanceof Error ? error.message : "Couldn't load this PDF.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingFile(false);
      });
    return () => controller.abort();
  }, [activeDocumentId]);

  // Jump to a citation highlight.
  const highlightNonce = highlight?.nonce ?? 0;
  useEffect(() => {
    if (!highlight) return;
    if (activeDocumentId && highlight.documentId && highlight.documentId !== activeDocumentId) return;
    const target = Math.max(1, highlight.page || 1);
    setPageNumber(target);
    setPageInput(String(target));
    const timer = window.setTimeout(() => scrollRef.current?.scrollTo({ top: 0 }), 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNonce, activeDocumentId]);

  const highlightTokens = useMemo(() => {
    if (!highlight || highlight.documentId !== activeDocumentId) return [];
    return tokenizeSnippet(highlight.snippet || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNonce, activeDocumentId]);

  const highlightPage =
    highlight && highlight.documentId === activeDocumentId ? Math.max(1, highlight.page || 1) : null;

  const highlightBoxes =
    highlight &&
    highlight.documentId === activeDocumentId &&
    highlightPage !== null &&
    pageNumber === highlightPage &&
    pageDims
      ? (highlight.bbox?.boxes || highlight.bbox?.rects || (highlight.bbox?.bbox ? [highlight.bbox.bbox] : []))
          .filter((box) => Array.isArray(box) && box.length === 4)
          .slice(0, 24)
      : [];

  // If the highlight targets a document that isn't active, ask the parent to switch.
  useEffect(() => {
    if (!highlight || !highlight.documentId) return;
    if (highlight.documentId !== activeDocumentId && documents.some((doc) => doc.id === highlight.documentId)) {
      onActiveDocumentChange?.(highlight.documentId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNonce]);

  const baseWidth = Math.max(220, (containerWidth || 640) - 32);
  const pageWidth = Math.round(baseWidth * zoom);

  const goToPage = useCallback(
    (next: number) => {
      if (!numPages) return;
      const clamped = Math.max(1, Math.min(numPages, next));
      setPageNumber(clamped);
      setPageInput(String(clamped));
      scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    },
    [numPages],
  );

  const commitPageInput = () => {
    const parsed = parseInt(pageInput.replace(/[^\d]/g, ""), 10);
    if (Number.isFinite(parsed)) goToPage(parsed);
    else setPageInput(String(pageNumber));
  };

  const onDocumentLoadSuccess = useCallback((pdf: PDFDocumentProxy) => {
    pdfRef.current = pdf;
    setNumPages(pdf.numPages);
    setPageNumber((current) => Math.max(1, Math.min(pdf.numPages, current)));
    setPageInput((current) => String(Math.max(1, Math.min(pdf.numPages, parseInt(current, 10) || 1))));
  }, []);

  const onDocumentLoadError = useCallback((error: Error) => {
    pdfRef.current = null;
    setFileError(error?.message ? `Couldn't open this PDF: ${error.message}` : "This PDF couldn't be opened.");
  }, []);

  const runSearch = useCallback(
    async (rawQuery: string, cycleFromCurrent = false) => {
      const query = rawQuery.trim();
      const pdf = pdfRef.current;
      if (!query || query.length < 2) {
        setSearchQuery("");
        setHits([]);
        setHitIndex(0);
        setSearching(false);
        return;
      }
      if (!pdf) return;
      if (cycleFromCurrent && query.toLowerCase() === searchQuery.toLowerCase() && hits.length > 0) {
        const nextIndex = (hitIndex + 1) % hits.length;
        setHitIndex(nextIndex);
        goToPage(hits[nextIndex]);
        return;
      }
      const seq = ++searchSeq.current;
      setSearching(true);
      setSearchQuery(query);
      const found: number[] = [];
      try {
        for (let index = 1; index <= pdf.numPages; index += 1) {
          if (searchSeq.current !== seq) return;
          const page = await pdf.getPage(index);
          const content = await page.getTextContent();
          if (textContentContains(content.items as { str?: string }[], query)) found.push(index);
        }
      } catch {
        // Ignore search failures on malformed pages.
      }
      if (searchSeq.current !== seq) return;
      setHits(found);
      setHitIndex(0);
      setSearching(false);
      if (found.length > 0) goToPage(found[0]);
    },
    [goToPage, hitIndex, hits, searchQuery],
  );

  const stepHit = (direction: 1 | -1) => {
    if (hits.length === 0) return;
    const nextIndex = (hitIndex + direction + hits.length) % hits.length;
    setHitIndex(nextIndex);
    goToPage(hits[nextIndex]);
  };

  const openSearch = () => {
    setSearchOpen(true);
    window.setTimeout(() => searchInputRef.current?.focus(), 40);
  };

  const closeSearch = () => {
    searchSeq.current += 1;
    setSearchOpen(false);
    setSearchInput("");
    setSearchQuery("");
    setHits([]);
    setHitIndex(0);
    setSearching(false);
  };

  const hasMultipleDocs = documents.length > 1;
  const zoomPct = Math.round(zoom * 100);
  const showHighlightBanner = Boolean(highlight && highlightPage !== null && pageNumber === highlightPage);

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-secondary", className)}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-separator bg-surface/85 px-2.5 py-2 backdrop-blur-xl sm:px-3">
        {hasMultipleDocs ? (
          <div className="relative min-w-0 flex-1 basis-[150px] sm:max-w-[240px]">
            <FileText className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-accent" />
            <select
              aria-label="Switch PDF"
              value={activeDocumentId ?? ""}
              onChange={(event) => onActiveDocumentChange?.(event.target.value)}
              className="h-8 w-full cursor-pointer appearance-none truncate rounded-[10px] border border-separator bg-secondary pl-7 pr-7 text-[12.5px] font-semibold text-primary outline-none transition-colors hover:bg-fill focus:border-accent"
            >
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1">
            <FileText className="size-3.5 shrink-0 text-accent" />
            <span className="truncate text-[12.5px] font-semibold text-primary" title={activeDoc?.title}>
              {activeDoc?.title || "No PDF selected"}
            </span>
          </div>
        )}

        {/* Page nav */}
        <div className="flex items-center gap-0.5 rounded-[10px] bg-secondary p-0.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={pageNumber <= 1 || !numPages}
            onClick={() => goToPage(pageNumber - 1)}
            className="press grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-surface hover:text-primary disabled:opacity-30"
          >
            <ChevronLeft className="size-4" />
          </button>
          <input
            aria-label="Page number"
            value={pageInput}
            onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, "").slice(0, 5))}
            onBlur={commitPageInput}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitPageInput();
                (event.target as HTMLInputElement).blur();
              }
            }}
            disabled={!numPages}
            inputMode="numeric"
            className="h-7 w-9 rounded-[7px] bg-surface text-center text-[12.5px] font-semibold text-primary outline-none tabular focus:ring-2 focus:ring-accent/40 disabled:opacity-40"
          />
          <span className="px-0.5 text-[12px] font-medium text-faint tabular">/ {numPages || "—"}</span>
          <button
            type="button"
            aria-label="Next page"
            disabled={pageNumber >= numPages || !numPages}
            onClick={() => goToPage(pageNumber + 1)}
            className="press grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-surface hover:text-primary disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        {/* Zoom */}
        <div className="flex items-center gap-0.5 rounded-[10px] bg-secondary p-0.5">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((value) => Math.max(MIN_ZOOM, Number((value - 0.1).toFixed(2))))}
            disabled={zoom <= MIN_ZOOM}
            className="press grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-surface hover:text-primary disabled:opacity-30"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Fit to width"
            className="press inline-flex h-7 min-w-[48px] items-center justify-center gap-1 rounded-[8px] px-1.5 text-[12px] font-semibold text-muted transition-colors hover:bg-surface hover:text-primary tabular"
          >
            {zoomPct === 100 ? <RotateCcw className="size-3" /> : null}
            {zoomPct}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((value) => Math.min(MAX_ZOOM, Number((value + 0.1).toFixed(2))))}
            disabled={zoom >= MAX_ZOOM}
            className="press grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-surface hover:text-primary disabled:opacity-30"
          >
            <ZoomIn className="size-3.5" />
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1">
          {searchOpen ? (
            <div className="flex items-center gap-0.5 rounded-[10px] border border-accent/40 bg-surface p-0.5 pl-2 shadow-[0_0_0_3px_var(--accent-soft)]">
              <Search className="size-3.5 shrink-0 text-faint" />
              <input
                ref={searchInputRef}
                value={searchInput}
                onChange={(event) => {
                  const value = event.target.value;
                  setSearchInput(value);
                  if (!value.trim()) {
                    searchSeq.current += 1;
                    setSearchQuery("");
                    setHits([]);
                    setSearching(false);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void runSearch(searchInput, event.shiftKey);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    closeSearch();
                  }
                }}
                placeholder="Find in PDF…"
                aria-label="Find in PDF"
                className="h-7 w-[104px] bg-transparent text-[12.5px] text-primary outline-none sm:w-[136px]"
              />
              {searching ? (
                <Loader2 className="size-3.5 animate-spin text-faint" />
              ) : searchQuery ? (
                <span className="whitespace-nowrap px-1 text-[11.5px] font-medium text-faint tabular">
                  {hits.length > 0 ? `${hitIndex + 1}/${hits.length}` : "0 hits"}
                </span>
              ) : null}
              <button
                type="button"
                aria-label="Previous match"
                disabled={hits.length === 0}
                onClick={() => stepHit(-1)}
                className="press grid size-6 place-items-center rounded-[7px] text-muted hover:bg-fill hover:text-primary disabled:opacity-30"
              >
                <ChevronUp className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next match"
                disabled={hits.length === 0}
                onClick={() => stepHit(1)}
                className="press grid size-6 place-items-center rounded-[7px] text-muted hover:bg-fill hover:text-primary disabled:opacity-30"
              >
                <ChevronDown className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Close search"
                onClick={closeSearch}
                className="press grid size-6 place-items-center rounded-[7px] text-faint hover:bg-fill hover:text-primary"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openSearch}
              aria-label="Find in PDF"
              title="Find in PDF"
              className="press grid size-8 place-items-center rounded-[10px] text-muted transition-colors hover:bg-fill hover:text-primary"
            >
              <Search className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Document surface */}
      <div ref={scrollRef} className="thin-scrollbar pdf-surface relative min-h-0 flex-1 overflow-auto bg-secondary">
        {!activeDoc ? (
          <ViewerMessage
            icon={<FileText className="size-6" />}
            title="No PDF to preview"
            body="Select a PDF from your scope to read it alongside the conversation."
          />
        ) : loadingFile ? (
          <ViewerMessage
            icon={<Loader2 className="size-6 animate-spin text-accent" />}
            title="Loading PDF…"
            body={activeDoc.title}
          />
        ) : fileError ? (
          <ViewerMessage
            icon={<TriangleAlert className="size-6 text-danger" />}
            title="Couldn't open this PDF"
            body={fileError}
          />
        ) : fileData ? (
          <div className="flex min-h-full w-full justify-center px-4 py-5">
            <Document
              key={activeDocumentId}
              file={fileData}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={
                <div className="flex items-center gap-2 py-16 text-[13px] text-muted">
                  <Loader2 className="size-4 animate-spin" />
                  Preparing pages…
                </div>
              }
              error={
                <ViewerMessage
                  icon={<TriangleAlert className="size-6 text-danger" />}
                  title="Couldn't render this PDF"
                  body="The file may be damaged or password protected."
                />
              }
              className="flex flex-col items-center"
            >
              {numPages > 0 ? (
                <div className="relative overflow-hidden rounded-[6px] shadow-card">
                  <Page
                    pageNumber={Math.min(pageNumber, numPages)}
                    width={pageWidth}
                    renderAnnotationLayer
                    renderTextLayer
                    onLoadSuccess={(page) => {
                      const viewport = page.getViewport({ scale: 1 });
                      setPageDims({ width: viewport.width, height: viewport.height });
                    }}
                    customTextRenderer={(textItem) =>
                      highlightTextItem(
                        textItem.str ?? "",
                        highlightPage !== null && pageNumber === highlightPage ? highlightTokens : [],
                        searchQuery,
                      )
                    }
                    loading={
                      <div
                        className="grid place-items-center bg-white text-[13px] text-slate-400"
                        style={{ width: pageWidth, height: Math.round(pageWidth * 1.294) }}
                      >
                        <Loader2 className="size-5 animate-spin" />
                      </div>
                    }
                  />
                  {highlightBoxes.length > 0 && pageDims ? (
                    <div className="pointer-events-none absolute inset-0" aria-hidden>
                      {highlightBoxes.map((box, index) => {
                        const [x0, y0, x1, y1] = box;
                        const left = Math.max(0, Math.min(100, (x0 / pageDims.width) * 100));
                        const top = Math.max(0, Math.min(100, (y0 / pageDims.height) * 100));
                        const width = Math.max(0.5, Math.min(100 - left, ((x1 - x0) / pageDims.width) * 100));
                        const height = Math.max(0.5, Math.min(100 - top, ((y1 - y0) / pageDims.height) * 100));
                        return (
                          <span
                            key={index}
                            className="absolute rounded-[2px] bg-[#ffd60a]/45 ring-1 ring-[#c28b00]/50 mix-blend-multiply"
                            style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                          />
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </Document>
          </div>
        ) : null}

        {showHighlightBanner && !loadingFile && !fileError ? (
          <div className="pointer-events-none sticky bottom-3 z-10 mx-auto flex w-fit max-w-[calc(100%-24px)] items-center gap-2 rounded-full border border-black/5 bg-surface/95 px-3.5 py-1.5 text-[12px] font-semibold text-primary shadow-float backdrop-blur-xl dark:border-white/10">
            <Highlighter className="size-3.5 shrink-0 text-[#c28b00]" />
            <span className="truncate">Cited passage highlighted · Page {highlightPage}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ViewerMessage({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
}) {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3.5 grid size-14 place-items-center rounded-[18px] bg-surface text-muted shadow-card">{icon}</span>
      <p className="text-[15px] font-semibold text-primary">{title}</p>
      {body ? <p className="mt-1.5 max-w-[320px] text-[13px] leading-relaxed text-muted">{body}</p> : null}
    </div>
  );
}

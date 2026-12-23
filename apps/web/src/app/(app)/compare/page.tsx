"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Download, FileText, GitCompareArrows, Loader2, Sparkles } from "lucide-react";
import { ApiError, api, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatBytes } from "@/lib/format";
import type { Citation, CompareMatrix, DocumentOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { CitationSheet } from "@/components/chat/citation-sheet";
import { citationNum, citationPage } from "@/components/chat/citation-pill";

export default function ComparePage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [criteriaInput, setCriteriaInput] = useState("");
  const [matrix, setMatrix] = useState<CompareMatrix | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, cfg] = await Promise.allSettled([
          api.documents.list({ status: "ready", limit: 200, sort: "newest" }),
          api.config.public(),
        ]);
        if (cancelled) return;
        if (list.status === "fulfilled") setDocs(list.value.items);
        else setError(errorMessage(list.reason));
        if (cfg.status === "fulfilled" && Object.keys(cfg.value.feature_flags || {}).length > 0) {
          setDisabled(!cfg.value.feature_flags.document_compare);
        }
      } finally {
        if (!cancelled) setLoadingDocs(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ids = new URLSearchParams(window.location.search).get("docs");
    if (ids) {
      setSelected(
        ids
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
          .slice(0, 5),
      );
    }
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 5) {
        toast.error("Up to 5 documents", "Remove one before adding another.");
        return prev;
      }
      return [...prev, id];
    });
  };

  const criteria = useMemo(
    () =>
      criteriaInput
        .split(/[,\n]/)
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 8),
    [criteriaInput],
  );

  const runCompare = useCallback(async () => {
    if (selected.length < 2) return;
    setComparing(true);
    setError(null);
    try {
      const result = await api.compare.run({
        document_ids: selected,
        criteria: criteria.length ? criteria : undefined,
      });
      setMatrix(result);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setDisabled(true);
        setError("Document comparison is disabled for your account. Ask an administrator to enable it.");
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setComparing(false);
    }
  }, [criteria, selected]);

  const exportMatrix = async (format: "md" | "csv" | "pdf") => {
    if (selected.length < 2) return;
    setExporting(format);
    try {
      const { blob, filename } = await api.compare.export({
        document_ids: selected,
        criteria: matrix?.criteria,
        format,
      });
      triggerBlobDownload(blob, filename || `document-comparison.${format}`);
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent">
            <GitCompareArrows className="size-3.5" /> Compare
          </div>
          <h1 className="text-large-title text-primary">Document comparison</h1>
          <p className="mt-1 max-w-[620px] text-[13.5px] text-muted">
            Build a criteria-by-document matrix with a page citation in every cell, then export it as Markdown, CSV, or PDF.
          </p>
        </div>
        <Link href="/library" className="press inline-flex h-9 items-center gap-1.5 rounded-[12px] border border-separator bg-surface px-3.5 text-[13px] font-semibold text-primary hover:bg-secondary">
          <FileText className="size-4" /> Open library
        </Link>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-primary">1. Pick documents</h2>
              <p className="mt-0.5 text-[12.5px] text-muted">Choose 2–5 ready documents.</p>
            </div>
            <span className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-semibold tabular text-muted">
              {selected.length}/5
            </span>
          </div>

          {loadingDocs ? (
            <div className="mt-4 space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : docs.length === 0 ? (
            <EmptyState
              compact
              icon={<FileText />}
              title="No ready documents"
              description="Upload and index a few PDFs or text files first."
              action={
                <Link href="/library">
                  <Button size="sm">Go to library</Button>
                </Link>
              }
            />
          ) : (
            <div className="thin-scrollbar mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {docs.map((doc) => {
                const active = selected.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggle(doc.id)}
                    className={cn(
                      "press flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
                      active
                        ? "border-accent/40 bg-accent-soft"
                        : "border-transparent bg-fill/50 hover:bg-fill",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-[6px] border",
                        active ? "border-accent bg-accent text-on-accent" : "border-separator-strong bg-surface",
                      )}
                    >
                      {active ? <Check className="size-3.5" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-primary">{doc.title}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                        {doc.page_count || 0} pages · {formatBytes(doc.size_bytes)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-4 border-t border-separator pt-4">
            <h2 className="text-[15px] font-semibold text-primary">2. Criteria</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Leave blank to auto-suggest criteria from document sections.
            </p>
            <textarea
              className="input-base mt-2.5 min-h-[76px] w-full resize-y"
              placeholder="Overview, Key figures & metrics, Risks..."
              value={criteriaInput}
              onChange={(event) => setCriteriaInput(event.target.value)}
            />
            <Button
              className="mt-3"
              fullWidth
              loading={comparing}
              disabled={selected.length < 2 || disabled}
              onClick={() => void runCompare()}
              leftIcon={<Sparkles className="size-4" />}
            >
              Build comparison
            </Button>
            {disabled ? (
              <p className="mt-2 text-center text-[12px] font-medium text-muted">
                Comparison is not enabled on this deployment yet.
              </p>
            ) : null}
          </div>
        </section>

        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          {comparing ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-muted">
              <Loader2 className="size-6 animate-spin" />
              <p className="text-[13.5px]">Retrieving evidence across your documents…</p>
            </div>
          ) : !matrix ? (
            <EmptyState
              icon={<GitCompareArrows />}
              title="Your comparison matrix will appear here"
              description="Select at least two documents on the left, then build a comparison with automatic citations."
            />
          ) : (
            <div>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-[16px] font-semibold text-primary">Comparison matrix</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {matrix.rows.length} criteria · {matrix.documents.length} documents
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(["md", "csv", "pdf"] as const).map((format) => (
                    <Button
                      key={format}
                      size="sm"
                      variant="outline"
                      loading={exporting === format}
                      onClick={() => void exportMatrix(format)}
                      leftIcon={<Download className="size-3.5" />}
                    >
                      {format.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="thin-scrollbar mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 w-[160px] rounded-tl-[14px] border-b border-separator bg-secondary px-3.5 py-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                        Criterion
                      </th>
                      {matrix.documents.map((doc) => (
                        <th
                          key={doc.id}
                          className="min-w-[220px] border-b border-l border-separator bg-secondary px-3.5 py-3 text-[13px] font-semibold text-primary last:rounded-tr-[14px]"
                        >
                          <span className="block truncate">{doc.title}</span>
                          <span className="mt-0.5 block text-[11.5px] font-medium text-faint">
                            {doc.page_count || 0} pages
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.rows.map((row, rowIndex) => (
                      <tr key={row.criterion}>
                        <th
                          scope="row"
                          className={cn(
                            "sticky left-0 z-10 border-b border-separator bg-surface px-3.5 py-3 align-top text-[13px] font-semibold text-primary",
                            rowIndex === matrix.rows.length - 1 && "rounded-bl-[14px]",
                          )}
                        >
                          {row.criterion}
                        </th>
                        {row.cells.map((cell) => (
                          <td
                            key={cell.document_id}
                            className="border-b border-l border-separator px-3.5 py-3 align-top text-[13px] leading-relaxed"
                          >
                            <p className={cell.found ? "text-secondary" : "text-faint italic"}>{cell.text}</p>
                            {cell.found && cell.citation ? (
                              <button
                                type="button"
                                onClick={() => setActiveCitation(cell.citation)}
                                className="press mt-2 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent hover:brightness-95"
                              >
                                [{citationNum(cell.citation)}] p.{citationPage(cell.citation)}
                                <ArrowRight className="size-3" />
                              </button>
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      <CitationSheet
        citation={activeCitation}
        open={Boolean(activeCitation)}
        onClose={() => setActiveCitation(null)}
        onOpenPdf={() => {
          if (activeCitation?.document_id) {
            window.location.href = `/library?doc=${activeCitation.document_id}&page=${citationPage(activeCitation)}`;
          }
        }}
      />
    </div>
  );
}

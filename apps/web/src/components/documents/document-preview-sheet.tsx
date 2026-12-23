"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Lightbulb, Loader2, MessageSquarePlus, Sparkles, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { formatBytes, formatNumber, pluralize } from "@/lib/format";
import type { DocumentOut } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { PdfViewer } from "@/components/pdf/pdf-viewer";

interface DocumentPreviewSheetProps {
  documentId: string | null;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
  onStartChat?: (doc: DocumentOut) => void;
}

export function DocumentPreviewSheet({
  documentId,
  open,
  onClose,
  onChanged,
  onStartChat,
}: DocumentPreviewSheetProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.documents.get(id);
      setDoc(res.document);
    } catch (err) {
      setDoc(null);
      setError(err instanceof Error ? err.message : "Couldn't load this document.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !documentId) return;
    setDoc(null);
    void load(documentId);
  }, [open, documentId, load]);

  const handleStartChat = () => {
    if (!doc) return;
    if (onStartChat) onStartChat(doc);
    else router.push(`/chat?docs=${encodeURIComponent(doc.id)}`);
    onClose();
  };

  const handleDownload = () => {
    if (!doc) return;
    const link = document.createElement("a");
    link.href = api.documents.fileUrl(doc.id, true);
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const ready = doc?.status === "ready";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        loading && !doc ? (
          <span className="inline-flex items-center gap-2 text-muted">
            <Loader2 className="size-4 animate-spin" /> Loading document…
          </span>
        ) : (
          (doc?.title ?? "Document preview")
        )
      }
      description={
        doc
          ? [
              doc.page_count ? pluralize(doc.page_count, "page") : "Pages pending",
              formatBytes(doc.size_bytes),
              doc.collection_name ? doc.collection_name : null,
              `${formatNumber(doc.chunk_count)} chunks`,
            ]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
      size="full"
      className="h-[88dvh] sm:h-[86dvh]"
      bodyClassName="flex min-h-0 flex-1 flex-col p-0"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {doc ? (
            <Button variant="outline" leftIcon={<Download className="size-4" />} onClick={handleDownload}>
              Download
            </Button>
          ) : null}
          <Button
            leftIcon={<MessageSquarePlus className="size-4" />}
            disabled={!ready}
            title={ready ? undefined : doc?.requires_password ? "Unlock this PDF before chatting with it" : "Wait until indexing finishes"}
            onClick={handleStartChat}
          >
            Chat with this PDF
          </Button>
        </>
      }
    >
      {error ? (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <span className="mb-3 grid size-13 place-items-center rounded-[16px] bg-danger-soft text-danger">
            <TriangleAlert className="size-6" />
          </span>
          <p className="text-[15px] font-semibold text-primary">Couldn&apos;t load this document</p>
          <p className="mt-1 max-w-[340px] text-[13px] text-muted">{error}</p>
          {documentId ? (
            <Button className="mt-4" variant="secondary" onClick={() => void load(documentId)}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : loading || !doc ? (
        <div className="flex h-full flex-col items-center justify-center gap-2.5 bg-secondary text-muted">
          <Loader2 className="size-5 animate-spin text-accent" />
          <span className="text-[13px] font-medium">Loading PDF…</span>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <PdfViewer
              key={doc.id}
              documents={[{ id: doc.id, title: doc.title }]}
              activeDocumentId={doc.id}
              className="min-h-0 flex-1"
            />
          </div>
          {doc.summary_text || doc.starter_questions?.length ? (
            <aside className="thin-scrollbar hidden w-[320px] shrink-0 overflow-y-auto border-l border-separator bg-surface p-4 lg:block">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.05em] text-faint">
                <Sparkles className="size-3.5 text-accent" /> Document insights
              </h3>
              {doc.summary_text ? (
                <p className="mt-2.5 text-[13px] leading-relaxed text-secondary">{doc.summary_text}</p>
              ) : null}
              {doc.insights_json?.key_numbers?.length ? (
                <div className="mt-4">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">Key figures</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {doc.insights_json.key_numbers.slice(0, 8).map((value) => (
                      <span key={value} className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-secondary">{value}</span>
                    ))}
                  </div>
                </div>
              ) : null}
              {doc.insights_json?.dates?.length ? (
                <div className="mt-4">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">Dates</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {doc.insights_json.dates.slice(0, 8).map((value) => (
                      <span key={value} className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-secondary">{value}</span>
                    ))}
                  </div>
                </div>
              ) : null}
              {doc.starter_questions?.length ? (
                <div className="mt-4">
                  <p className="flex items-center gap-1 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                    <Lightbulb className="size-3.5" /> Starter questions
                  </p>
                  <div className="mt-1.5 space-y-1.5">
                    {doc.starter_questions.slice(0, 5).map((question) => (
                      <button
                        key={question}
                        type="button"
                        disabled={!ready}
                        onClick={() => {
                          router.push(`/chat?docs=${encodeURIComponent(doc.id)}&prompt=${encodeURIComponent(question)}`);
                          onClose();
                        }}
                        className="press block w-full rounded-[11px] bg-fill/60 px-3 py-2 text-left text-[12.5px] leading-snug text-secondary transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-50"
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </aside>
          ) : null}
        </div>
      )}
      {doc && !ready && !error ? (
        <div className="pointer-events-none absolute inset-x-0 top-[68px] z-20 flex justify-center px-4">
          <span className="pointer-events-auto rounded-full border border-black/5 bg-surface/95 px-3.5 py-1.5 text-[12px] font-medium text-muted shadow-float backdrop-blur-xl dark:border-white/10">
            {doc.requires_password
              ? "This PDF is password protected — unlock it from the library to preview it."
              : doc.status === "failed"
                ? doc.error_message || "Indexing failed. You can still preview the original PDF."
                : "Indexing in progress — the original PDF is available to preview."}
          </span>
        </div>
      ) : null}
      {onChanged ? <span className="hidden" aria-hidden onClick={onChanged} /> : null}
    </Sheet>
  );
}

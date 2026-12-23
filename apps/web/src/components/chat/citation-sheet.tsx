"use client";

import { FileText, FileX2 } from "lucide-react";
import type { Citation } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { citationNum, citationPage } from "@/components/chat/citation-pill";

interface CitationSheetProps {
  citation: Citation | null;
  open: boolean;
  onClose: () => void;
  /** Jump the viewer to the citation and close the sheet. */
  onOpenPdf: (citation: Citation) => void;
}

/** Mobile bottom sheet showing a citation's source, page, and verbatim snippet. */
export function CitationSheet({ citation, open, onClose, onOpenPdf }: CitationSheetProps) {
  const available = citation ? citation.source_available !== false && Boolean(citation.document_id) : false;

  return (
    <Sheet
      open={open && Boolean(citation)}
      onClose={onClose}
      title={citation ? `Source [${citationNum(citation)}] · Page ${citationPage(citation)}` : "Source"}
      description={citation?.document_name}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            leftIcon={available ? <FileText className="size-4" /> : <FileX2 className="size-4" />}
            disabled={!available}
            onClick={() => {
              if (citation) onOpenPdf(citation);
            }}
          >
            View in PDF
          </Button>
        </>
      }
    >
      {citation ? (
        <div className="space-y-4 pb-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent">
              <FileText className="size-3.5 shrink-0" />
              <span className="truncate">{citation.document_name}</span>
            </span>
            <span className="inline-flex items-center rounded-full bg-fill px-2.5 py-1 text-[12px] font-semibold text-muted tabular">
              Page {citationPage(citation)}
            </span>
            {citation.section ? (
              <span className="inline-flex max-w-full items-center rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-muted">
                <span className="truncate">{citation.section}</span>
              </span>
            ) : null}
          </div>

          <div>
            <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">
              Cited passage
            </p>
            <blockquote className="rounded-[14px] border-l-[3px] border-accent bg-secondary px-4 py-3 text-[13.5px] leading-relaxed text-secondary">
              &ldquo;{citation.snippet}&rdquo;
            </blockquote>
          </div>

          {available ? (
            <p className="text-[12px] leading-snug text-faint">
              Tap &ldquo;View in PDF&rdquo; to jump to this page with the passage highlighted.
            </p>
          ) : (
            <p className="rounded-[12px] bg-warning-soft px-3.5 py-2.5 text-[12.5px] font-medium leading-snug text-secondary">
              The original PDF is no longer available in your library, so this passage can&apos;t be opened.
            </p>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

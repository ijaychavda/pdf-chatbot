"use client";

import { useEffect, useState, type ComponentType } from "react";
import { Loader2 } from "lucide-react";
import type { PdfViewerProps } from "@/components/pdf/pdf-viewer-inner";

/**
 * Client-only PDF viewer wrapper. react-pdf / pdf.js rely on browser APIs, so the
 * implementation is loaded with a browser-only dynamic import after mount and
 * code-split from the pages that don't need it.
 */
export function PdfViewer(props: PdfViewerProps) {
  const [Inner, setInner] = useState<ComponentType<PdfViewerProps> | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/components/pdf/pdf-viewer-inner")
      .then((mod) => {
        if (!cancelled) setInner(() => mod.PdfViewerInner);
      })
      .catch(() => {
        // If the chunk fails to load, the next mount will retry the import.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!Inner) {
    return (
      <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2.5 bg-secondary text-muted">
        <Loader2 className="size-5 animate-spin text-accent" />
        <span className="text-[13px] font-medium">Loading viewer…</span>
      </div>
    );
  }

  return <Inner {...props} />;
}

export type { PdfHighlight, PdfViewerProps, ViewerDocument } from "@/components/pdf/pdf-viewer-inner";

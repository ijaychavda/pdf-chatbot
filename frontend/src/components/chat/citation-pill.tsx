"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, FileText, FileX2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";
import type { Citation } from "@/lib/types";

export function citationPage(citation: Citation): number {
  return citation.page ?? citation.page_number ?? 1;
}

export function citationNum(citation: Citation): number {
  return citation.num ?? citation.citation_num ?? 0;
}

interface CitationPillProps {
  num: number;
  citation?: Citation;
  active?: boolean;
  onOpen?: (citation: Citation | undefined, anchor: HTMLElement) => void;
  onHover?: (citation: Citation | undefined, anchor: HTMLElement) => void;
  onHoverEnd?: () => void;
}

export function CitationPill({ num, citation, active = false, onOpen, onHover, onHoverEnd }: CitationPillProps) {
  const label = citation
    ? `Source ${num}: ${citation.document_name}, page ${citationPage(citation)}`
    : `Source ${num}`;
  if (!onOpen && !onHover) {
    return (
      <span className="citation-pill" aria-label={label}>
        {num}
      </span>
    );
  }
  return (
    <button
      type="button"
      className="citation-pill cursor-pointer"
      data-active={active ? "true" : undefined}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.(citation, event.currentTarget);
      }}
      onMouseEnter={(event) => onHover?.(citation, event.currentTarget)}
      onMouseLeave={() => onHoverEnd?.()}
      onFocus={(event) => onHover?.(citation, event.currentTarget)}
      onBlur={() => onHoverEnd?.()}
    >
      {num}
    </button>
  );
}

const CARD_WIDTH = 344;

export function CitationHoverCard({
  citation,
  anchorRect,
  onOpenSource,
  onMouseEnter,
  onMouseLeave,
  onDismiss,
}: {
  citation: Citation | null;
  anchorRect: DOMRect | null;
  onOpenSource?: (citation: Citation) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onDismiss?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!citation || !anchorRect) return;
    const card = cardRef.current;
    const height = card?.offsetHeight ?? 180;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = anchorRect.left + anchorRect.width / 2 - CARD_WIDTH / 2;
    left = Math.max(12, Math.min(left, vw - CARD_WIDTH - 12));
    let top = anchorRect.bottom + 10;
    if (top + height > vh - 12) {
      const above = anchorRect.top - height - 10;
      top = above >= 12 ? above : Math.max(12, vh - height - 12);
    }
    setStyle({ top, left, width: CARD_WIDTH });
  }, [citation, anchorRect]);

  useEffect(() => {
    if (!citation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss?.();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [citation, onDismiss]);

  if (!mounted) return null;

  const available = citation ? citation.source_available !== false && Boolean(citation.document_id) : false;

  return createPortal(
    <AnimatePresence>
      {citation ? (
        <motion.div
          ref={cardRef}
          initial={{ opacity: 0, y: 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          style={{ position: "fixed", ...style }}
          className="z-[105] hidden overflow-hidden rounded-[18px] border border-separator bg-surface shadow-pop dark:border-white/10 md:block"
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          role="tooltip"
        >
          <div className="flex items-start gap-2.5 px-4 pb-2 pt-3.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent">
              {available ? <FileText className="size-4" /> : <FileX2 className="size-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold leading-snug text-primary" title={citation.document_name}>
                {citation.document_name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                <span className="tabular">Page {citationPage(citation)}</span>
                {citation.section ? (
                  <>
                    <span className="text-faint">·</span>
                    <span className="truncate">{citation.section}</span>
                  </>
                ) : null}
              </p>
            </div>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent tabular">
              [{citationNum(citation)}]
            </span>
          </div>
          <div className="px-4 pb-3">
            <div className="max-h-[132px] overflow-y-auto rounded-[12px] bg-secondary px-3 py-2.5 text-[12.5px] leading-relaxed text-primary thin-scrollbar">
              “{citation.snippet}”
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-separator bg-secondary/50 px-4 py-2">
            {available ? (
              <>
                <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-faint">
                  Click the citation to view this passage in the PDF
                </span>
                {onOpenSource ? (
                  <button
                    type="button"
                    onClick={() => onOpenSource(citation)}
                    className="press inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent-soft"
                  >
                    Open source
                    <ArrowUpRight className="size-3.5 shrink-0" />
                  </button>
                ) : null}
              </>
            ) : (
              <span className="text-[11.5px] text-faint">The original PDF is no longer available.</span>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/** Compact citation chip used in lists (saved answers, citation sheets). */
export function CitationChip({
  citation,
  onClick,
  className,
}: {
  citation: Citation;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        "press inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-left text-[12px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent disabled:hover:bg-accent-soft disabled:hover:text-accent",
        className,
      )}
    >
      <span className="tabular">[{citationNum(citation)}]</span>
      <span className="truncate">{citation.document_name}</span>
      <span className="shrink-0 opacity-70 tabular">p.{citationPage(citation)}</span>
    </button>
  );
}

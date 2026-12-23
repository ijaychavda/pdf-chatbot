"use client";

import { Check, FileText, FolderClosed } from "lucide-react";
import type { ReactNode } from "react";
import { ProgressBar, StatusBadge } from "@/components/ui/status-badge";
import { cn, formatBytes, formatNumber, pluralize } from "@/lib/format";
import type { DocumentOut } from "@/lib/types";

const PALETTES = [
  { from: "#E3F0FF", to: "#C7DFFF", ink: "#0A6CFF", darkFrom: "#16304F", darkTo: "#10233D", darkInk: "#7CB8FF" },
  { from: "#EEE9FF", to: "#D9CFFF", ink: "#5B4BD6", darkFrom: "#28234D", darkTo: "#1B1838", darkInk: "#B0A6FF" },
  { from: "#E2F7EC", to: "#C5EEDB", ink: "#1B8A55", darkFrom: "#153529", darkTo: "#0F261D", darkInk: "#6EE0A5" },
  { from: "#FFF1DC", to: "#FFE0B8", ink: "#C26A00", darkFrom: "#3D2A12", darkTo: "#2B1D0C", darkInk: "#FFC46B" },
  { from: "#FFE7EC", to: "#FFD0DA", ink: "#D62D52", darkFrom: "#3F1B25", darkTo: "#2C1219", darkInk: "#FF8FA6" },
  { from: "#DFF5F8", to: "#C1EAF0", ink: "#0E8396", darkFrom: "#123239", darkTo: "#0C2429", darkInk: "#67D6E6" },
];

export function paletteFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTES[hash % PALETTES.length];
}

function SelectCheckbox({
  checked,
  onToggle,
  label,
  className,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "press grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] transition-all",
        checked
          ? "border-accent bg-accent text-on-accent"
          : "border-separator-strong bg-surface/90 text-transparent hover:border-accent/70",
        className,
      )}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </button>
  );
}

export function PdfThumb({ doc, className }: { doc: Pick<DocumentOut, "id" | "title">; className?: string }) {
  const palette = paletteFor(doc.id || doc.title);
  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden rounded-[13px]", className)}
      style={{ background: `linear-gradient(135deg, ${palette.from}, ${palette.to})` }}
      aria-hidden
    >
      <div className="absolute -right-5 -top-6 size-24 rounded-full bg-white/35 blur-xl dark:bg-white/10" />
      <div className="relative flex h-[76%] w-[44%] min-w-[56px] max-w-[92px] flex-col justify-between rounded-[7px] bg-white p-2 shadow-[0_4px_14px_rgba(0,0,0,0.12),0_1px_2px_rgba(0,0,0,0.08)]">
        <div className="space-y-[5px]">
          <div className="h-[5px] w-[62%] rounded-full" style={{ background: palette.ink, opacity: 0.85 }} />
          <div className="h-[3px] w-full rounded-full bg-slate-200" />
          <div className="h-[3px] w-[86%] rounded-full bg-slate-200" />
          <div className="h-[3px] w-[92%] rounded-full bg-slate-200" />
          <div className="h-[3px] w-[70%] rounded-full bg-slate-200" />
        </div>
        <div className="flex items-center justify-between">
          <span
            className="rounded-[3px] px-1 py-[1.5px] text-[7px] font-bold leading-none tracking-[0.04em] text-white"
            style={{ background: palette.ink }}
          >
            PDF
          </span>
          <FileText className="size-[11px]" style={{ color: palette.ink }} />
        </div>
      </div>
    </div>
  );
}

export function DocumentIconTile({
  doc,
  className,
  iconClassName,
}: {
  doc: Pick<DocumentOut, "id" | "title">;
  className?: string;
  iconClassName?: string;
}) {
  const palette = paletteFor(doc.id || doc.title);
  return (
    <div
      className={cn("grid size-10 shrink-0 place-items-center rounded-[11px]", className)}
      style={{ background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`, color: palette.ink }}
      aria-hidden
    >
      <FileText className={cn("size-[18px]", iconClassName)} strokeWidth={2} />
    </div>
  );
}

function CollectionPill({ doc }: { doc: DocumentOut }) {
  if (!doc.collection_name) return null;
  return (
    <span className="inline-flex max-w-[140px] items-center gap-1.5 rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-medium text-muted">
      <FolderClosed className="size-3 shrink-0 text-accent" />
      <span className="truncate">{doc.collection_name}</span>
    </span>
  );
}

interface PdfCardProps {
  doc: DocumentOut;
  selected?: boolean;
  onToggleSelect?: () => void;
  onOpen?: () => void;
  menu?: ReactNode;
  className?: string;
}

export function PdfCard({ doc, selected = false, onToggleSelect, onOpen, menu, className }: PdfCardProps) {
  const processing = ["queued", "parsing", "ocr", "indexing"].includes(doc.status);
  const pages = doc.page_count ? pluralize(doc.page_count, "page") : "Pages pending";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen?.();
        }
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col rounded-[18px] bg-surface p-3 text-left shadow-card outline-none transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float dark:border dark:border-white/[0.06]",
        selected && "ring-2 ring-accent ring-offset-2 ring-offset-canvas",
        className,
      )}
    >
      <div className="relative">
        <PdfThumb doc={doc} className="aspect-[4/3] w-full" />
        {onToggleSelect ? (
          <SelectCheckbox
            checked={selected}
            onToggle={onToggleSelect}
            label={selected ? `Deselect ${doc.title}` : `Select ${doc.title}`}
            className={cn(
              "absolute left-2 top-2 shadow-sm transition-opacity",
              selected ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
            )}
          />
        ) : null}
        {menu ? (
          <div className="absolute right-1.5 top-1.5 rounded-full bg-surface/80 backdrop-blur-md dark:bg-black/40" onClick={(event) => event.stopPropagation()}>
            {menu}
          </div>
        ) : null}
        <div className="pointer-events-none absolute bottom-2 left-2">
          <span className="rounded-full bg-surface/85 px-2 py-0.5 shadow-sm backdrop-blur-md dark:bg-black/50">
            <StatusBadge status={doc.requires_password ? "failed" : doc.status} className="bg-transparent! px-0!" label={doc.requires_password ? "Password locked" : undefined} />
          </span>
        </div>
        <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/35 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md tabular">
          {doc.page_count ? `${formatNumber(doc.page_count)}p` : "…"}
        </span>
      </div>

      <div className="mt-3 flex min-w-0 flex-1 flex-col px-0.5 pb-0.5">
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug tracking-[-0.008em] text-primary" title={doc.title}>
          {doc.title}
        </h3>
        <p className="mt-1 truncate text-[12px] text-muted tabular">
          {pages} · {formatBytes(doc.size_bytes)}
        </p>

        {processing ? (
          <div className="mt-2.5">
            <div className="mb-1 flex items-center justify-between text-[11.5px] font-medium text-muted">
              <span className="truncate">{doc.stage_message || "Processing"}</span>
              <span className="tabular">{Math.round(doc.progress_pct || 0)}%</span>
            </div>
            <ProgressBar value={doc.progress_pct} tone={doc.status === "ocr" ? "warning" : "accent"} />
          </div>
        ) : null}

        {doc.status === "failed" && !doc.requires_password ? (
          <p className="mt-2 line-clamp-2 text-[12px] leading-snug text-danger" title={doc.error_message || undefined}>
            {doc.error_message || "Indexing failed. Try re-indexing."}
          </p>
        ) : null}

        <div className="mt-2.5 flex min-h-[22px] flex-wrap items-center gap-1.5">
          <CollectionPill doc={doc} />
          {(doc.tags || []).slice(0, 2).map((tag) => (
            <span key={tag} className="max-w-[90px] truncate rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-medium text-muted">
              #{tag}
            </span>
          ))}
          {doc.is_scanned ? (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11.5px] font-medium text-warning">OCR</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function PdfListRow({ doc, selected = false, onToggleSelect, onOpen, menu }: PdfCardProps) {
  const processing = ["queued", "parsing", "ocr", "indexing"].includes(doc.status);
  const pages = doc.page_count ? pluralize(doc.page_count, "page") : "—";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen?.();
        }
      }}
      className={cn(
        "group flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-fill/60 sm:px-4",
        selected && "bg-accent-soft/60 hover:bg-accent-soft/70",
      )}
    >
      {onToggleSelect ? (
        <SelectCheckbox
          checked={selected}
          onToggle={onToggleSelect}
          label={selected ? `Deselect ${doc.title}` : `Select ${doc.title}`}
        />
      ) : null}
      <DocumentIconTile doc={doc} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[14px] font-semibold text-primary">{doc.title}</p>
          {doc.requires_password ? <StatusBadge status="failed" label="Locked" /> : <StatusBadge status={doc.status} className="hidden sm:inline-flex" />}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted tabular">
          <span>{pages}</span>
          <span className="text-faint">·</span>
          <span>{formatBytes(doc.size_bytes)}</span>
          {doc.collection_name ? (
            <>
              <span className="hidden text-faint sm:inline">·</span>
              <span className="hidden max-w-[140px] items-center gap-1 truncate sm:inline-flex">
                <FolderClosed className="size-3 text-accent" />
                {doc.collection_name}
              </span>
            </>
          ) : null}
          {processing ? (
            <>
              <span className="text-faint">·</span>
              <span className="text-accent">
                {doc.stage_message || "Processing"} {Math.round(doc.progress_pct || 0)}%
              </span>
            </>
          ) : null}
          {doc.status === "failed" && !doc.requires_password && doc.error_message ? (
            <>
              <span className="text-faint">·</span>
              <span className="max-w-[240px] truncate text-danger">{doc.error_message}</span>
            </>
          ) : null}
        </div>
        {processing ? <ProgressBar value={doc.progress_pct} tone={doc.status === "ocr" ? "warning" : "accent"} className="mt-2 h-1" /> : null}
      </div>
      <div className="hidden shrink-0 sm:block">
        {!doc.requires_password ? <StatusBadge status={doc.status} /> : null}
      </div>
      {menu ? (
        <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
          {menu}
        </div>
      ) : null}
    </div>
  );
}

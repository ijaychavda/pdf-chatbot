"use client";

import { Files, FolderClosed, Library, PencilLine, Plus } from "lucide-react";
import { cn, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut } from "@/lib/types";
import { CollectionGlyph } from "@/components/collections/collection-glyph";

interface SourceChipBarProps {
  scopeMode: "selected" | "collection" | "all";
  documents: Pick<DocumentOut, "id" | "title">[];
  collection?: Pick<CollectionOut, "name" | "color" | "icon"> | null;
  onEdit: () => void;
  editLabel?: string;
  className?: string;
  extra?: React.ReactNode;
}

export function SourceChipBar({
  scopeMode,
  documents,
  collection,
  onEdit,
  editLabel = "Change",
  className,
  extra,
}: SourceChipBarProps) {
  const count = documents.length;
  let label: React.ReactNode;
  let icon: React.ReactNode;

  if (scopeMode === "all") {
    label = (
      <>
        <span className="font-semibold text-primary">All Library</span>
        <span className="text-faint">·</span>
        <span>{pluralize(count, "PDF")}</span>
      </>
    );
    icon = <Library className="size-3.5 text-accent" />;
  } else if (scopeMode === "collection") {
    label = (
      <>
        {collection ? (
          <CollectionGlyph color={collection.color} icon={collection.icon} size="xs" className="size-5 rounded-[6px] [&>svg]:size-3" />
        ) : (
          <FolderClosed className="size-3.5 text-accent" />
        )}
        <span className="max-w-[150px] truncate font-semibold text-primary">{collection?.name || "Collection"}</span>
        <span className="text-faint">·</span>
        <span>{pluralize(count, "PDF")}</span>
      </>
    );
    icon = null;
  } else {
    label = (
      <>
        <Files className="size-3.5 text-accent" />
        <span className="font-semibold text-primary">{pluralize(count, "PDF")}</span>
        <span className="text-faint">selected</span>
      </>
    );
    icon = null;
  }

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1.5 border-b border-separator bg-surface/70 px-3 py-1.5 backdrop-blur-xl sm:px-4",
        className,
      )}
      aria-label="Chat source scope"
    >
      <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-muted">{icon}{label}</span>

      {scopeMode === "selected" && count > 0 ? (
        <div className="suggested-chip-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <span className="h-3.5 w-px shrink-0 bg-separator" aria-hidden />
          {documents.slice(0, 6).map((doc) => (
            <span
              key={doc.id}
              title={doc.title}
              className="max-w-[150px] shrink-0 truncate rounded-full bg-fill px-2.5 py-0.5 text-[11.5px] font-medium text-muted"
            >
              {doc.title}
            </span>
          ))}
          {count > 6 ? (
            <span className="shrink-0 rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-medium text-faint">
              +{count - 6}
            </span>
          ) : null}
        </div>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[12px] text-faint">
          {scopeMode === "all"
            ? "Every ready PDF is searchable"
            : scopeMode === "collection"
              ? "Scoped to this collection"
              : ""}
        </span>
      )}

      {extra ? <div className="ml-auto flex shrink-0 items-center">{extra}</div> : null}
      <button
        type="button"
        onClick={onEdit}
        className={cn(
          "press inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-accent transition-colors hover:bg-accent-soft",
          !extra && "ml-auto",
        )}
      >
        {scopeMode === "selected" && count === 0 ? <Plus className="size-3.5" /> : <PencilLine className="size-3" />}
        {editLabel}
      </button>
    </div>
  );
}

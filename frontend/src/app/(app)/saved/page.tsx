"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  CircleAlert,
  Copy,
  Download,
  FileText,
  MessageSquarePlus,
  MessageSquareText,
  NotebookPen,
  PencilLine,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatDateTime, formatRelative, pluralize, stripMarkdown } from "@/lib/format";
import type { Citation, DocumentOut, SavedNote } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { ActionMenu, type MenuItemDef } from "@/components/ui/menu";
import { ConfirmDialog, Sheet } from "@/components/ui/sheet";
import { CitationSheet } from "@/components/chat/citation-sheet";
import { CitationChip, citationNum, citationPage } from "@/components/chat/citation-pill";
import { Markdown } from "@/components/chat/markdown";

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "saved-answer";
}

function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input.split(",")) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, 32);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= 12) break;
  }
  return tags;
}

function savedToMarkdown(note: SavedNote): string {
  const lines: string[] = [`# ${note.title}`, "", `_Saved ${formatDateTime(note.created_at)}_`, "", note.content.trim(), ""];
  if (note.tags.length > 0) lines.push(`Tags: ${note.tags.map((tag) => `#${tag.replace(/\s+/g, "-")}`).join(" ")}`, "");
  if (note.citations.length > 0) {
    lines.push("## Sources", "");
    note.citations.forEach((citation) => {
      lines.push(
        `- **[${citationNum(citation)}]** ${citation.document_name}, page ${citationPage(citation)}${
          citation.section ? ` — ${citation.section}` : ""
        }`,
      );
      lines.push(`  > ${citation.snippet.replace(/\n+/g, " ")}`);
    });
    lines.push("");
  }
  return lines.join("\n");
}

function SavedSkeleton() {
  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-9 w-40" />
          <Skeleton className="mt-2.5 h-4 w-64" />
        </div>
        <Skeleton className="hidden h-10 w-36 rounded-full lg:block" />
      </div>
      <Skeleton className="mt-6 h-11 w-full rounded-full" />
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-8 w-16 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <div className="mt-6 space-y-4">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="rounded-[20px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06]">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-[12px]" />
              <div className="flex-1">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-2 h-3 w-1/4" />
              </div>
            </div>
            <Skeleton className="mt-4 h-3.5 w-full" />
            <Skeleton className="mt-2 h-3.5 w-11/12" />
            <Skeleton className="mt-2 h-3.5 w-3/4" />
            <div className="mt-5 flex gap-2">
              <Skeleton className="h-7 w-36 rounded-full" />
              <Skeleton className="h-7 w-28 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EditNoteDialog({
  note,
  open,
  onClose,
  onSubmit,
}: {
  note: SavedNote | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: { title: string; tags: string[]; content: string; folder: string | null }) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [content, setContent] = useState("");
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && note) {
      setTitle(note.title);
      setTagsInput(note.tags.join(", "));
      setContent(note.content);
      setFolder(note.folder || "");
      setError(null);
      setBusy(false);
    }
  }, [open, note]);

  const previewTags = useMemo(() => parseTags(tagsInput), [tagsInput]);

  const submit = async () => {
    const cleaned = title.trim();
    if (!cleaned) {
      setError("Please give this saved answer a title.");
      return;
    }
    if (!content.trim()) {
      setError("Note content cannot be empty.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ title: cleaned, tags: previewTags, content: content.trim(), folder: folder.trim() || null });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      title="Edit saved answer"
      description="Rename this note and organize it with tags you can filter by."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save changes
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <label htmlFor="saved-title" className="mb-1.5 block text-[13px] font-medium text-muted">
            Title
          </label>
          <input
            id="saved-title"
            className="input-base"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Contract renewal risks"
            maxLength={240}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="saved-folder" className="mb-1.5 block text-[13px] font-medium text-muted">
            Folder <span className="font-normal text-faint">(optional)</span>
          </label>
          <input
            id="saved-folder"
            className="input-base"
            value={folder}
            onChange={(event) => setFolder(event.target.value)}
            placeholder="e.g. Contracts"
            maxLength={120}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="saved-content" className="mb-1.5 block text-[13px] font-medium text-muted">
            Note content
          </label>
          <textarea
            id="saved-content"
            className="input-base min-h-[180px] w-full resize-y font-mono text-[13px] leading-relaxed"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Write or edit your note in Markdown…"
          />
          <p className="mt-1.5 text-[12px] text-faint">Markdown is supported. Citations stay attached to this note.</p>
        </div>
        <div>
          <label htmlFor="saved-tags" className="mb-1.5 block text-[13px] font-medium text-muted">
            Tags
          </label>
          <input
            id="saved-tags"
            className="input-base"
            value={tagsInput}
            onChange={(event) => setTagsInput(event.target.value)}
            placeholder="e.g. contract, risks, q3"
            autoComplete="off"
          />
          <p className="mt-1.5 text-[12px] text-faint">Separate tags with commas — up to 12 tags, 32 characters each.</p>
          {previewTags.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {previewTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent"
                >
                  <Tag className="size-3" />
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        {note ? (
          <div className="rounded-[14px] bg-secondary px-3.5 py-3">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">Preview</p>
            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-secondary">{stripMarkdown(note.content)}</p>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-[12px] bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger">
            {error}
          </p>
        ) : null}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}

export default function SavedPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { dataVersion } = useUpload();

  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [total, setTotal] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [documents, setDocuments] = useState<DocumentOut[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [documentId, setDocumentId] = useState("");

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [editTarget, setEditTarget] = useState<SavedNote | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedNote | null>(null);
  const [citationSheet, setCitationSheet] = useState<{ note: SavedNote; citation: Citation } | null>(null);

  const seqRef = useRef(0);
  const loadedOnceRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    api.documents
      .list({ sort: "name", limit: 200 })
      .then((res) => {
        if (!cancelled) setDocuments(res.items);
      })
      .catch(() => {
        // The PDF filter is optional; ignore failures and keep the rest of the notebook usable.
      });
    return () => {
      cancelled = true;
    };
  }, [dataVersion]);

  useEffect(() => {
    const seq = ++seqRef.current;
    const isFirst = !loadedOnceRef.current;
    setLoading(true);
    api.saved
      .list({
        search: search || undefined,
        tag: tagFilter || undefined,
        document_id: documentId || undefined,
        limit: 200,
      })
      .then((res) => {
        if (seq !== seqRef.current) return;
        setNotes(res.items);
        setTotal(res.total);
        setTags(res.tags);
        setLoadError(null);
        loadedOnceRef.current = true;
        setLoadedOnce(true);
      })
      .catch((err) => {
        if (seq !== seqRef.current) return;
        if (!loadedOnceRef.current) setLoadError(errorMessage(err));
        else toast.error("Couldn't refresh saved answers", errorMessage(err));
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false);
      });
  }, [search, tagFilter, documentId, dataVersion, reloadKey, toast]);

  const hasActiveFilters = Boolean(searchInput.trim()) || Boolean(tagFilter) || Boolean(documentId);

  const clearFilters = useCallback(() => {
    setSearchInput("");
    setSearch("");
    setTagFilter("");
    setDocumentId("");
  }, []);

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleCopy = useCallback(
    async (note: SavedNote) => {
      try {
        if (!navigator.clipboard) throw new Error("Clipboard is not available in this browser.");
        await navigator.clipboard.writeText(note.content);
        toast.success("Copied to clipboard", note.title);
      } catch (err) {
        toast.error("Couldn't copy answer", errorMessage(err));
      }
    },
    [toast],
  );

  const handleExport = useCallback((note: SavedNote) => {
    const blob = new Blob([savedToMarkdown(note)], { type: "text/markdown;charset=utf-8" });
    triggerBlobDownload(blob, `${slugify(note.title)}.md`);
  }, []);

  const handleExportFormat = useCallback(
    async (note: SavedNote, format: "md" | "pdf" | "anki") => {
      try {
        const { blob, filename } = await api.saved.export(note.id, format);
        triggerBlobDownload(blob, filename || `${slugify(note.title)}.${format === "anki" ? "csv" : format}`);
      } catch (err) {
        toast.error("Export failed", errorMessage(err));
      }
    },
    [toast],
  );

  const handleShareNote = useCallback(
    async (note: SavedNote) => {
      try {
        const res = await api.shares.create({ resource_type: "saved_note", resource_id: note.id });
        const url = `${window.location.origin}${res.share.url || `/share/${res.share.token}`}`;
        try {
          await navigator.clipboard?.writeText(url);
          toast.success("Share link copied", url);
        } catch {
          toast.success("Share link created", url);
        }
      } catch (err) {
        toast.error("Couldn't create share link", errorMessage(err));
      }
    },
    [toast],
  );

  const handleEditSubmit = useCallback(
    async (payload: { title: string; tags: string[]; content: string; folder: string | null }) => {
      if (!editTarget) return;
      try {
        const res = await api.saved.update(editTarget.id, payload);
        setNotes((prev) => prev.map((note) => (note.id === editTarget.id ? res.note : note)));
        setEditTarget(null);
        toast.success("Saved answer updated");
        setReloadKey((value) => value + 1);
      } catch (err) {
        throw new Error(errorMessage(err));
      }
    },
    [editTarget, toast],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await api.saved.remove(deleteTarget.id);
      setNotes((prev) => prev.filter((note) => note.id !== deleteTarget.id));
      setTotal((value) => Math.max(0, value - 1));
      toast.success("Removed from saved answers", deleteTarget.title);
      setDeleteTarget(null);
      setReloadKey((value) => value + 1);
    } catch (err) {
      toast.error("Couldn't delete saved answer", errorMessage(err));
      throw err;
    }
  }, [deleteTarget, toast]);

  const firstCitationById = useCallback((citation: Citation, note: SavedNote) => {
    setCitationSheet({ note, citation });
  }, []);

  const menuFor = (note: SavedNote): MenuItemDef[] => [
    { label: "Edit note", icon: PencilLine, onClick: () => setEditTarget(note) },
    { label: "Copy answer", icon: Copy, onClick: () => void handleCopy(note) },
    { label: "Create share link", icon: Share2, onClick: () => void handleShareNote(note) },
    {
      label: "Export as Markdown",
      icon: Download,
      onClick: () => handleExport(note),
    },
    {
      label: "Export as PDF",
      icon: Download,
      onClick: () => void handleExportFormat(note, "pdf"),
    },
    {
      label: "Export for Anki (CSV)",
      icon: Download,
      onClick: () => void handleExportFormat(note, "anki"),
    },
    ...(note.conversation_id
      ? [
          {
            label: "Open original chat",
            icon: MessageSquareText,
            separatorBefore: true,
            onClick: () => router.push(`/chat/${note.conversation_id}`),
          },
        ]
      : []),
    {
      label: "Delete saved answer",
      icon: Trash2,
      tone: "danger" as const,
      separatorBefore: true,
      onClick: () => setDeleteTarget(note),
    },
  ];

  /* ------------------------------------------------------------ early returns */

  if (!loadedOnce && loading) return <SavedSkeleton />;

  if (!loadedOnce && loadError) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load your saved answers"
          description={loadError}
          action={
            <Button onClick={() => setReloadKey((value) => value + 1)} loading={loading}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  /* ------------------------------------------------------------ render */

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">Saved</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            {total === 1 ? "1 saved answer" : `${total.toLocaleString()} saved answers`}
            <span className="mx-1.5 text-faint">·</span>
            Your curated notebook — citations stay attached
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/chat"
            className="press hidden h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover sm:inline-flex"
          >
            <Plus className="size-4" strokeWidth={2.6} />
            Ask a question
          </Link>
          <HeaderActions className="hidden lg:flex" />
        </div>
      </header>

      {/* Search + filters */}
      <section className="mt-5 sm:mt-6" aria-label="Search and filter saved answers">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search saved titles, answers, or source PDFs…"
              aria-label="Search saved answers"
              className="h-11 w-full rounded-full border border-separator bg-surface pl-11 pr-11 text-[14px] text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-shadow placeholder:text-faint focus:border-accent/60 focus:shadow-[0_0_0_4px_var(--accent-soft)] [&::-webkit-search-cancel-button]:hidden"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                }}
                aria-label="Clear search"
                className="press absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          <div className="relative shrink-0 sm:w-[230px]">
            <FileText className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-faint" />
            <select
              aria-label="Filter by source PDF"
              value={documentId}
              onChange={(event) => setDocumentId(event.target.value)}
              className={cn(
                "h-11 w-full cursor-pointer appearance-none truncate rounded-full border bg-surface pl-9 pr-9 text-[13.5px] font-medium text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-colors hover:bg-secondary focus:border-accent focus:shadow-[0_0_0_3.5px_var(--accent-soft)]",
                documentId ? "border-accent/50 bg-accent-soft text-accent" : "border-separator",
              )}
            >
              <option value="">All source PDFs</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          </div>
        </div>

        {tags.length > 0 || hasActiveFilters ? (
          <div className="suggested-chip-scroll mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setTagFilter("")}
              className={cn(
                "press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors",
                !tagFilter ? "bg-primary text-[var(--bg-surface)]" : "bg-fill text-muted hover:text-primary",
              )}
            >
              All notes
            </button>
            {tags.map((tag) => {
              const active = tagFilter.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(active ? "" : tag)}
                  className={cn(
                    "press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors",
                    active ? "bg-accent text-on-accent" : "bg-fill text-muted hover:bg-accent-soft hover:text-accent",
                  )}
                >
                  <Tag className="size-3" />
                  {tag}
                </button>
              );
            })}
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="press ml-1 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Notebook */}
      <section className="mt-6" aria-label="Saved answers" aria-busy={loading}>
        {loading && notes.length > 0 ? (
          <div className="mb-3 flex items-center gap-2 px-1 text-[12.5px] font-medium text-accent">
            <span className="size-3.5 animate-spin rounded-full border-2 border-accent/30 border-t-accent" aria-hidden />
            Updating notebook…
          </div>
        ) : null}

        {!loading && notes.length === 0 ? (
          hasActiveFilters ? (
            <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
              <EmptyState
                icon={<Search />}
                title="No saved answers match"
                description={
                  search
                    ? `Nothing in your notebook matches “${search}” with the current filters. Try a different keyword or clear the filters.`
                    : "Try a different tag or source PDF, or reset the filters to see every saved answer."
                }
                action={
                  <Button variant="secondary" leftIcon={<RotateCcw className="size-4" />} onClick={clearFilters}>
                    Reset filters
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
              <EmptyState
                icon={<NotebookPen />}
                title="Your notebook is empty"
                description="Tap the bookmark icon on any answer in a chat to save it here. Saved answers keep their original citations, so you can revisit the exact source pages later."
                action={
                  <Link
                    href="/chat"
                    className="press inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover"
                  >
                    <MessageSquarePlus className="size-4" />
                    Start a chat
                  </Link>
                }
              />
            </div>
          )
        ) : (
          <div className="space-y-4">
            {notes.map((note) => {
              const plainLength = stripMarkdown(note.content).length;
              const collapsible = plainLength > 520 || note.content.length > 900;
              const expanded = expandedIds.has(note.id);
              const clipped = collapsible && !expanded;
              return (
                <article
                  key={note.id}
                  className="overflow-hidden rounded-[20px] bg-surface shadow-card transition-shadow dark:border dark:border-white/[0.06]"
                >
                  {/* Header */}
                  <div className="flex items-start gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-gradient-to-br from-accent-soft to-indigo-soft text-accent">
                      <Bookmark className="size-[18px] fill-current" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-[16px] font-semibold leading-snug tracking-[-0.012em] text-primary sm:text-[17px]">
                        {note.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-faint">
                        <span className="tabular" title={formatDateTime(note.created_at)}>
                          Saved {formatRelative(note.created_at)}
                        </span>
                        {note.conversation_id ? (
                          <>
                            <span aria-hidden>·</span>
                            <Link
                              href={`/chat/${note.conversation_id}`}
                              className="inline-flex items-center gap-1 rounded-full font-semibold text-accent transition-colors hover:text-accent-hover"
                            >
                              <MessageSquareText className="size-3.5" />
                              Open original chat
                            </Link>
                          </>
                        ) : (
                          <>
                            <span aria-hidden>·</span>
                            <span>Original chat not linked</span>
                          </>
                        )}
                        <span aria-hidden>·</span>
                        <span>{pluralize(note.citations.length, "source")}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(note)}
                        aria-label="Copy answer"
                        title="Copy answer"
                        className="press hidden size-8 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary sm:grid"
                      >
                        <Copy className="size-4" />
                      </button>
                      <ActionMenu items={menuFor(note)} label={`Actions for ${note.title}`} width={224} />
                    </div>
                  </div>

                  {/* Body */}
                  <div className="relative px-4 sm:px-5">
                    <div
                      className={cn(
                        "overflow-hidden transition-[max-height]",
                        clipped && "max-h-[300px]",
                      )}
                    >
                      <Markdown content={note.content} citations={note.citations} compact />
                    </div>
                    {clipped ? (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-24 items-end justify-center bg-gradient-to-t from-surface via-surface/85 to-transparent">
                        <button
                          type="button"
                          onClick={() => toggleExpanded(note.id)}
                          className="press pointer-events-auto mb-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-separator bg-surface px-3.5 text-[12.5px] font-semibold text-primary shadow-sm transition-colors hover:bg-secondary"
                        >
                          Show full answer
                          <ChevronDown className="size-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {collapsible && expanded ? (
                    <div className="mt-2 flex justify-center px-4 sm:px-5">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(note.id)}
                        className="press inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold text-muted transition-colors hover:bg-fill hover:text-primary"
                      >
                        Collapse answer
                        <ChevronDown className="size-3.5 rotate-180" />
                      </button>
                    </div>
                  ) : null}

                  {/* Footer: tags + citations */}
                  {note.tags.length > 0 || note.citations.length > 0 ? (
                    <div className="mt-3 space-y-2.5 border-t border-separator bg-secondary/40 px-4 py-3 sm:px-5">
                      {note.citations.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-0.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">
                            Sources
                          </span>
                          {note.citations.map((citation, index) => (
                            <CitationChip
                              key={`${citation.chunk_id || citation.document_id || "src"}-${citationNum(citation)}-${index}`}
                              citation={citation}
                              onClick={() => firstCitationById(citation, note)}
                            />
                          ))}
                        </div>
                      ) : null}
                      {note.tags.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-0.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">
                            Tags
                          </span>
                          {note.tags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setTagFilter(tag)}
                              title={`Filter by “${tag}”`}
                              className="press inline-flex items-center gap-1 rounded-full bg-fill px-2.5 py-1 text-[12px] font-semibold text-muted transition-colors hover:bg-accent-soft hover:text-accent"
                            >
                              <Tag className="size-3" />
                              {tag}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
            {notes.length > 0 ? (
              <p className="px-1 pt-1 text-center text-[12px] text-faint">
                {notes.length === 1 ? "1 saved answer" : `${notes.length} saved answers`} shown
                {hasActiveFilters ? " · filters applied" : ""}
              </p>
            ) : null}
          </div>
        )}
      </section>

      {/* Edit dialog */}
      <EditNoteDialog
        note={editTarget}
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        onSubmit={handleEditSubmit}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete saved answer?"
        description={
          <>
            <span className="font-semibold text-primary">“{deleteTarget?.title}”</span> will be removed from your
            notebook. The original conversation and PDFs are not affected.
          </>
        }
        confirmLabel="Delete note"
        tone="danger"
        onConfirm={handleDelete}
      />

      {/* Citation details */}
      <CitationSheet
        citation={citationSheet?.citation ?? null}
        open={Boolean(citationSheet)}
        onClose={() => setCitationSheet(null)}
        onOpenPdf={(citation) => {
          setCitationSheet(null);
          if (citation.document_id) router.push(`/library?doc=${citation.document_id}`);
        }}
      />
    </div>
  );
}

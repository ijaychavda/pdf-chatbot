"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  Eye,
  FileText,
  FolderInput,
  FolderPlus,
  GitCompareArrows,
  Info,
  LayoutGrid,
  List,
  MessageSquarePlus,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tags,
  Trash2,
  Upload,
  X,
  LockKeyhole,
  BarChart3,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatNumber, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut } from "@/lib/types";
import { useUpload } from "@/components/providers/upload-provider";
import { useToast } from "@/components/providers/toast-provider";
import { UploadDropzone } from "@/components/pdf/upload-dropzone";
import { PdfCard, PdfListRow } from "@/components/pdf/pdf-card";
import { DocumentPreviewSheet } from "@/components/documents/document-preview-sheet";
import {
  DocumentDetailsDialog,
  MoveDocumentDialog,
  RenameDocumentDialog,
  TagsDocumentDialog,
  UnlockDocumentDialog,
} from "@/components/documents/document-dialogs";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { ActionMenu, type MenuItemDef } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Sheet } from "@/components/ui/sheet";
import { EmptyState, Spinner } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented";

const PROCESSING = new Set(["queued", "parsing", "ocr", "indexing"]);
const VIEW_KEY = "pdfchat:library-view";
const PAGE_LIMIT = 200;

type StatusFilter = "all" | "ready" | "processing" | "failed";
type SortKey = "newest" | "oldest" | "name" | "size" | "pages";
type DialogKind = "rename" | "tags" | "move" | "details" | "unlock";

interface DocumentsExplorerProps {
  /** When set, the explorer is locked to this collection (collection detail page). */
  collectionId?: string | null;
  /** Deep-link document to open in the preview sheet. */
  initialDocId?: string | null;
  onPreviewClose?: () => void;
  onChanged?: () => void;
  className?: string;
}

const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  name: "Title A–Z",
  size: "Largest file",
  pages: "Most pages",
};

function SelectShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative inline-flex items-center", className)}>
      {children}
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
    </div>
  );
}

/* ------------------------------------------------------------------ bulk move */

function BulkMoveDialog({
  open,
  onClose,
  count,
  collections,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  collections: CollectionOut[];
  onConfirm: (collectionId: string | null) => Promise<void>;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (open && !initialised) {
      setTarget(null);
      setInitialised(true);
    }
    if (!open) setInitialised(false);
  }, [open, initialised]);

  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(target);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      title="Move PDFs"
      description={`Move ${pluralize(count, "selected PDF")} into a collection.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Move {count > 1 ? `${count} PDFs` : "PDF"}
          </Button>
        </>
      }
    >
      <div className="max-h-[320px] space-y-1.5 overflow-y-auto thin-scrollbar">
        <button
          type="button"
          onClick={() => setTarget(null)}
          className={cn(
            "flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
            target === null ? "border-accent bg-accent-soft" : "border-transparent bg-secondary hover:bg-fill/70",
          )}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-fill text-muted">
            <FolderInput className="size-[18px]" />
          </span>
          <span className="flex-1 text-[14px] font-semibold text-primary">No collection</span>
          {target === null ? <Check className="size-[18px] text-accent" strokeWidth={2.6} /> : null}
        </button>
        {collections.map((collection) => {
          const active = target === collection.id;
          return (
            <button
              key={collection.id}
              type="button"
              onClick={() => setTarget(collection.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
                active ? "border-accent bg-accent-soft" : "border-transparent bg-secondary hover:bg-fill/70",
              )}
            >
              <CollectionGlyph color={collection.color} icon={collection.icon} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-primary">{collection.name}</span>
                <span className="block text-[12px] text-muted">{pluralize(collection.document_count, "PDF")}</span>
              </span>
              {active ? <Check className="size-[18px] shrink-0 text-accent" strokeWidth={2.6} /> : null}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ explorer */

export function DocumentsExplorer({
  collectionId = null,
  initialDocId = null,
  onPreviewClose,
  onChanged,
  className,
}: DocumentsExplorerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { dataVersion } = useUpload();
  const lockedCollection = collectionId ?? null;

  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [collectionsLoaded, setCollectionsLoaded] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: DialogKind; doc: DocumentOut } | null>(null);
  const [deleteRequest, setDeleteRequest] = useState<{ ids: string[]; title?: string } | null>(null);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);

  const requestSeq = useRef(0);

  // Restore view preference.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_KEY);
      if (stored === "grid" || stored === "list") setView(stored);
    } catch {
      // ignore
    }
  }, []);

  const changeView = (next: "grid" | "list") => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // ignore
    }
  };

  // Debounce the search box.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Keep the collection filter valid even if a collection gets deleted.
  useEffect(() => {
    if (lockedCollection || !collectionsLoaded) return;
    if (collectionFilter !== "all" && collectionFilter !== "none" && !collections.some((c) => c.id === collectionFilter)) {
      setCollectionFilter("all");
    }
  }, [collections, collectionsLoaded, collectionFilter, lockedCollection]);

  const refreshCollections = useCallback(async () => {
    try {
      const res = await api.collections.list();
      setCollections(res.items);
    } catch {
      // Sidebar filters can survive a transient failure; keep the previous list.
    } finally {
      setCollectionsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refreshCollections();
  }, [refreshCollections, dataVersion]);

  const effectiveCollection =
    lockedCollection ?? (collectionFilter === "all" ? undefined : collectionFilter === "none" ? "none" : collectionFilter);

  const loadDocs = useCallback(
    async (silent = false) => {
      const seq = ++requestSeq.current;
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.documents.list({
          search: search || undefined,
          status: status === "all" ? undefined : status,
          collection_id: effectiveCollection,
          sort,
          limit: PAGE_LIMIT,
          offset: 0,
        });
        if (seq !== requestSeq.current) return;
        setDocs(res.items);
        setTotal(res.total);
        setError(null);
        setSelected((prev) => {
          if (prev.size === 0) return prev;
          const visible = new Set(res.items.map((doc) => doc.id));
          const next = new Set(Array.from(prev).filter((id) => visible.has(id)));
          return next.size === prev.size ? prev : next;
        });
      } catch (err) {
        if (seq !== requestSeq.current) return;
        if (!silent) setError(errorMessage(err));
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [search, status, effectiveCollection, sort],
  );

  useEffect(() => {
    void loadDocs(false);
  }, [loadDocs, dataVersion]);

  // Poll while anything in the current list is processing.
  const hasProcessing = useMemo(() => docs.some((doc) => PROCESSING.has(doc.status)), [docs]);
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = window.setInterval(() => void loadDocs(true), 1300);
    return () => window.clearInterval(timer);
  }, [hasProcessing, loadDocs]);

  // Open deep-linked document preview.
  useEffect(() => {
    if (!initialDocId) return;
    setPreviewDocId(initialDocId);
    setHighlightId(initialDocId);
  }, [initialDocId]);

  const closePreview = () => {
    setPreviewDocId(null);
    setHighlightId(null);
    onPreviewClose?.();
  };

  const notifyChanged = useCallback(() => {
    onChanged?.();
  }, [onChanged]);

  const reloadAll = useCallback(
    async (silent = true) => {
      await Promise.all([loadDocs(silent), refreshCollections()]);
    },
    [loadDocs, refreshCollections],
  );

  const handleDocChanged = useCallback(
    (updated?: DocumentOut) => {
      if (updated) {
        setDocs((prev) => prev.map((doc) => (doc.id === updated.id ? updated : doc)));
      }
      void loadDocs(true);
      void refreshCollections();
      notifyChanged();
    },
    [loadDocs, refreshCollections, notifyChanged],
  );

  /* ---------------------------------------------------------------- selection */

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allVisibleSelected = docs.length > 0 && docs.every((doc) => selected.has(doc.id));
  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(docs.map((doc) => doc.id)));
    }
  };

  const selectedIds = useMemo(() => Array.from(selected), [selected]);
  const selectedDocs = useMemo(() => docs.filter((doc) => selected.has(doc.id)), [docs, selected]);

  /* ---------------------------------------------------------------- single actions */

  const openDialog = (kind: DialogKind, doc: DocumentOut) => setDialog({ kind, doc });

  const startChatWith = (doc: DocumentOut) => {
    router.push(`/chat?docs=${encodeURIComponent(doc.id)}`);
  };

  const downloadDoc = (doc: DocumentOut) => {
    const link = document.createElement("a");
    link.href = api.documents.fileUrl(doc.id, true);
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const reindexDoc = async (doc: DocumentOut) => {
    try {
      const res = await api.documents.reindex(doc.id);
      toast.success("Re-indexing started", doc.title);
      handleDocChanged(res.document);
    } catch (err) {
      toast.error("Couldn't re-index PDF", errorMessage(err));
    }
  };

  const buildMenu = (doc: DocumentOut): MenuItemDef[] => {
    const processing = PROCESSING.has(doc.status);
    const items: MenuItemDef[] = [
      { label: processing ? "Preview" : "Preview PDF", icon: Eye, onClick: () => { setPreviewDocId(doc.id); setHighlightId(doc.id); } },
      { label: "Start chat", icon: MessageSquarePlus, disabled: doc.status !== "ready", onClick: () => startChatWith(doc) },
      { label: "Rename", icon: PencilLine, separatorBefore: true, onClick: () => openDialog("rename", doc) },
      { label: "Edit tags", icon: Tags, onClick: () => openDialog("tags", doc) },
      { label: "Move to collection", icon: FolderInput, onClick: () => openDialog("move", doc) },
      { label: "Details & stats", icon: BarChart3, onClick: () => openDialog("details", doc) },
      { label: "Download", icon: Download, separatorBefore: true, onClick: () => downloadDoc(doc) },
    ];
    if (doc.requires_password) {
      items.push({ label: "Unlock PDF", icon: LockKeyhole, onClick: () => openDialog("unlock", doc) });
    } else {
      items.push({ label: "Re-index", icon: RefreshCw, disabled: processing, onClick: () => void reindexDoc(doc) });
    }
    items.push({
      label: "Delete",
      icon: Trash2,
      tone: "danger",
      separatorBefore: true,
      onClick: () => setDeleteRequest({ ids: [doc.id], title: doc.title }),
    });
    return items;
  };

  /* ---------------------------------------------------------------- bulk actions */

  const runBulk = async (key: string, task: () => Promise<void>) => {
    if (bulkBusy) return;
    setBulkBusy(key);
    try {
      await task();
    } finally {
      setBulkBusy(null);
    }
  };

  const bulkMove = async (target: string | null) => {
    const ids = selectedIds;
    setBulkBusy("move");
    try {
      const results = await Promise.allSettled(
        ids.map((id) => api.documents.update(id, { collection_id: target })),
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      const targetName = target ? collections.find((c) => c.id === target)?.name : null;
      if (failed > 0) {
        toast.error(`Moved ${ids.length - failed} of ${ids.length} PDFs`, "Some PDFs couldn't be moved. Please try again.");
      } else {
        toast.success(targetName ? `Moved to ${targetName}` : "Removed from collection", pluralize(ids.length, "PDF"));
      }
      setBulkMoveOpen(false);
      setSelected(new Set());
      await reloadAll(true);
      notifyChanged();
    } catch (err) {
      toast.error("Couldn't move PDFs", errorMessage(err));
    } finally {
      setBulkBusy(null);
    }
  };

  const bulkReindex = () =>
    runBulk("reindex", async () => {
      const ids = selectedIds.filter((id) => {
        const doc = docs.find((item) => item.id === id);
        return doc && !doc.requires_password && !PROCESSING.has(doc.status);
      });
      if (ids.length === 0) {
        toast.info("Nothing to re-index", "Selected PDFs are already processing or password locked.");
        return;
      }
      const results = await Promise.allSettled(ids.map((id) => api.documents.reindex(id)));
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed > 0) toast.error(`Re-indexed ${ids.length - failed} of ${ids.length} PDFs`);
      else toast.success(`Re-indexing ${pluralize(ids.length, "PDF")}`, "Answers will use the refreshed index once ready.");
      setSelected(new Set());
      await reloadAll(true);
      notifyChanged();
    });

  const confirmDelete = async () => {
    const request = deleteRequest;
    if (!request) return;
    const results = await Promise.allSettled(request.ids.map((id) => api.documents.remove(id)));
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) {
      toast.error(
        request.ids.length > 1 ? `Deleted ${request.ids.length - failed} of ${request.ids.length} PDFs` : "Couldn't delete PDF",
        "Please try again.",
      );
    } else if (request.ids.length > 1) {
      toast.success(`Deleted ${pluralize(request.ids.length, "PDF")}`, "Their indexed chunks were removed too.");
    } else {
      toast.success("PDF deleted", request.title || "The document and its index were removed.");
    }
    if (previewDocId && request.ids.includes(previewDocId)) {
      setPreviewDocId(null);
      setHighlightId(null);
    }
    if (dialog && request.ids.includes(dialog.doc.id)) setDialog(null);
    setDeleteRequest(null);
    setSelected(new Set());
    await reloadAll(true);
    notifyChanged();
  };

  /* ---------------------------------------------------------------- filter helpers */

  const hasActiveFilters =
    Boolean(search) ||
    status !== "all" ||
    (!lockedCollection && collectionFilter !== "all");

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("all");
    if (!lockedCollection) setCollectionFilter("all");
  };

  const filterCollectionName =
    collectionFilter !== "all" && collectionFilter !== "none"
      ? collections.find((c) => c.id === collectionFilter)?.name ?? "collection"
      : null;

  const processingCount = docs.filter((doc) => PROCESSING.has(doc.status)).length;
  const readyCount = docs.filter((doc) => doc.status === "ready").length;

  /* ---------------------------------------------------------------- render */

  return (
    <div className={cn("min-w-0", className)}>
      {/* Upload */}
      <UploadDropzone variant="compact" collectionId={lockedCollection} />

      {/* Search + filter toolbar */}
      <div className="mt-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[190px] flex-1 basis-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search PDFs by title, filename, or tag…"
              aria-label="Search PDFs"
              className="h-10 w-full rounded-[12px] border border-separator bg-surface pl-9 pr-9 text-[13.5px] text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-shadow placeholder:text-faint focus:border-accent focus:shadow-[0_0_0_3.5px_var(--accent-soft)]"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput("")}
                className="press absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-faint hover:bg-fill hover:text-primary"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          <SelectShell className="hidden sm:inline-flex">
            <select
              aria-label="Sort documents"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="h-10 cursor-pointer appearance-none rounded-[12px] border border-separator bg-surface pl-3 pr-8 text-[13px] font-semibold text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-colors hover:bg-secondary focus:border-accent"
            >
              {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </SelectShell>

          {!lockedCollection ? (
            <SelectShell className="hidden lg:inline-flex">
              <select
                aria-label="Filter by collection"
                value={collectionFilter}
                onChange={(event) => setCollectionFilter(event.target.value)}
                className="h-10 max-w-[190px] cursor-pointer appearance-none truncate rounded-[12px] border border-separator bg-surface pl-3 pr-8 text-[13px] font-semibold text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-colors hover:bg-secondary focus:border-accent"
              >
                <option value="all">All collections</option>
                <option value="none">No collection</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.name}
                  </option>
                ))}
              </select>
            </SelectShell>
          ) : null}

          <button
            type="button"
            onClick={() => setFiltersOpen((value) => !value)}
            className={cn(
              "press relative grid size-10 place-items-center rounded-[12px] border border-separator bg-surface text-muted shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-secondary hover:text-primary lg:hidden",
              (status !== "all" || (!lockedCollection && collectionFilter !== "all")) && "border-accent/50 text-accent",
            )}
            aria-label="Filters and sorting"
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="size-4" />
            {status !== "all" || (!lockedCollection && collectionFilter !== "all") ? (
              <span className="absolute right-2 top-2 size-1.5 rounded-full bg-accent" />
            ) : null}
          </button>

          <SegmentedControl
            size="lg"
            ariaLabel="Layout"
            value={view}
            onChange={changeView}
            options={[
              { value: "grid", label: "", icon: <LayoutGrid /> },
              { value: "list", label: "", icon: <List /> },
            ]}
            className="[&_button]:px-3"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            size="md"
            ariaLabel="Filter by status"
            value={status}
            onChange={(value) => setStatus(value)}
            options={[
              { value: "all", label: "All" },
              { value: "ready", label: "Ready" },
              { value: "processing", label: "Processing" },
              { value: "failed", label: "Failed" },
            ]}
          />

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-accent hover:bg-accent-soft"
            >
              <X className="size-3.5" />
              Clear filters
            </button>
          ) : null}

          <div className="ml-auto flex items-center gap-2 text-[12.5px] text-muted">
            {refreshing || (hasProcessing && loading === false) ? (
              <span className="inline-flex items-center gap-1.5 text-accent">
                <Spinner className="size-3.5" />
                Live
              </span>
            ) : null}
            <span className="tabular">
              {loading ? "Loading…" : `${formatNumber(total)} ${total === 1 ? "PDF" : "PDFs"}`}
              {hasActiveFilters && !loading ? " match" : ""}
            </span>
          </div>
        </div>

        {/* Mobile / tablet expanded filter sheet-ish panel */}
        {filtersOpen ? (
          <div className="grid gap-3 rounded-[16px] border border-separator bg-surface p-3.5 shadow-card dark:border-white/10 lg:hidden">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-semibold text-muted">Sort by</span>
                <SelectShell className="w-full">
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortKey)}
                    className="h-10 w-full cursor-pointer appearance-none rounded-[11px] border border-separator bg-secondary pl-3 pr-8 text-[13px] font-medium text-primary outline-none focus:border-accent"
                  >
                    {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                      <option key={key} value={key}>
                        {SORT_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </label>
              {!lockedCollection ? (
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-semibold text-muted">Collection</span>
                  <SelectShell className="w-full">
                    <select
                      value={collectionFilter}
                      onChange={(event) => setCollectionFilter(event.target.value)}
                      className="h-10 w-full cursor-pointer appearance-none rounded-[11px] border border-separator bg-secondary pl-3 pr-8 text-[13px] font-medium text-primary outline-none focus:border-accent"
                    >
                      <option value="all">All collections</option>
                      <option value="none">No collection</option>
                      {collections.map((collection) => (
                        <option key={collection.id} value={collection.id}>
                          {collection.name}
                        </option>
                      ))}
                    </select>
                  </SelectShell>
                </label>
              ) : null}
            </div>
            {!lockedCollection ? (
              <div className="flex flex-wrap gap-2">
                {collections.map((collection) => {
                  const active = collectionFilter === collection.id;
                  return (
                    <button
                      key={collection.id}
                      type="button"
                      onClick={() => setCollectionFilter(active ? "all" : collection.id)}
                      className={cn(
                        "press inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 text-[12.5px] font-semibold transition-colors",
                        active ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
                      )}
                    >
                      <CollectionGlyph color={collection.color} icon={collection.icon} size="xs" />
                      {collection.name}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Active filter chip summary */}
      {hasActiveFilters && !loading ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
          <span>Filtering by</span>
          {search ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
              “{search}”
            </span>
          ) : null}
          {status !== "all" ? (
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold capitalize text-accent">{status}</span>
          ) : null}
          {filterCollectionName ? (
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">{filterCollectionName}</span>
          ) : collectionFilter === "none" && !lockedCollection ? (
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">No collection</span>
          ) : null}
        </div>
      ) : null}

      {/* Selection summary */}
      {docs.length > 0 && !loading && !error ? (
        <div className="mt-4 mb-2.5 flex items-center gap-2 px-0.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={allVisibleSelected}
            onClick={toggleSelectAll}
            className="press inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-[12.5px] font-semibold text-muted transition-colors hover:text-primary"
          >
            <span
              className={cn(
                "grid size-[18px] place-items-center rounded-full border-[1.5px] transition-colors",
                allVisibleSelected ? "border-accent bg-accent text-on-accent" : "border-separator-strong text-transparent",
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
            {allVisibleSelected ? "Deselect all" : "Select all"}
          </button>
          <span className="text-[12px] text-faint">
            {readyCount > 0 || processingCount > 0
              ? [readyCount > 0 ? `${readyCount} ready` : null, processingCount > 0 ? `${processingCount} processing` : null]
                  .filter(Boolean)
                  .join(" · ")
              : null}
          </span>
        </div>
      ) : null}

      {/* Content */}
      {loading && docs.length === 0 ? (
        view === "grid" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="rounded-[18px] bg-surface p-3 shadow-card dark:border dark:border-white/[0.06]">
                <div className="shimmer aspect-[4/3] w-full rounded-[13px]" />
                <div className="shimmer mt-3 h-4 w-4/5 rounded-md" />
                <div className="shimmer mt-2 h-3 w-1/2 rounded-md" />
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-[18px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 border-b border-separator px-4 py-3 last:border-0">
                <div className="shimmer size-10 rounded-[11px]" />
                <div className="flex-1">
                  <div className="shimmer h-4 w-2/5 rounded-md" />
                  <div className="shimmer mt-2 h-3 w-1/4 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : error ? (
        <div className="rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
          <EmptyState
            icon={<CircleAlert />}
            title="We couldn't load your library"
            description={error}
            action={
              <Button onClick={() => void loadDocs(false)} loading={loading}>
                Try again
              </Button>
            }
          />
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
          {hasActiveFilters ? (
            <EmptyState
              icon={<Search />}
              title="No PDFs match these filters"
              description={
                search
                  ? `Nothing matched “${search}”. Try a shorter keyword or clear the filters.`
                  : "Try another status or collection, or clear the filters to see everything."
              }
              action={
                <Button variant="tinted" onClick={clearFilters} leftIcon={<X className="size-4" />}>
                  Clear filters
                </Button>
              }
            />
          ) : lockedCollection ? (
            <EmptyState
              icon={<Upload />}
              title="This collection is empty"
              description="Upload PDFs above to add them straight into this collection, then start a chat scoped to all of them."
            />
          ) : (
            <EmptyState
              icon={<FileText />}
              title="Your library is waiting for its first PDF"
              description="Drag PDFs into the upload bar above — you can add up to 10 at once. Once indexed, ask questions and every answer will cite exact pages."
              action={
                <Button variant="tinted" onClick={() => setCollectionDialogOpen(true)} leftIcon={<FolderPlus className="size-4" />}>
                  Create a collection
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <>
          {view === "grid" ? (
            <div className="grid grid-cols-2 gap-3 pb-24 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 lg:pb-4">
              {docs.map((doc) => (
                <PdfCard
                  key={doc.id}
                  doc={doc}
                  selected={selected.has(doc.id)}
                  onToggleSelect={() => toggleSelect(doc.id)}
                  onOpen={() => {
                    setPreviewDocId(doc.id);
                    setHighlightId(doc.id);
                  }}
                  menu={<ActionMenu items={buildMenu(doc)} label={`Actions for ${doc.title}`} />}
                  className={highlightId === doc.id && !selected.has(doc.id) ? "ring-2 ring-accent/45" : undefined}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-[18px] bg-surface pb-20 shadow-card dark:border dark:border-white/[0.06] lg:pb-0">
              <div className="divide-y divide-separator">
                {docs.map((doc) => (
                  <PdfListRow
                    key={doc.id}
                    doc={doc}
                    selected={selected.has(doc.id)}
                    onToggleSelect={() => toggleSelect(doc.id)}
                    onOpen={() => {
                      setPreviewDocId(doc.id);
                      setHighlightId(doc.id);
                    }}
                    menu={<ActionMenu items={buildMenu(doc)} label={`Actions for ${doc.title}`} />}
                  />
                ))}
              </div>
            </div>
          )}
          {total > docs.length ? (
            <p className="mt-4 text-center text-[12.5px] text-muted">
              Showing the first {formatNumber(docs.length)} of {formatNumber(total)} PDFs. Narrow your search to see
              more.
            </p>
          ) : null}
        </>
      )}

      {/* Bulk action bar */}
      {selected.size > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex justify-center px-3 lg:bottom-6">
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-[22px] border border-white/40 bg-[var(--bg-glass-strong)] p-1.5 pl-3 shadow-pop backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 thin-scrollbar">
            <span className="mr-1 shrink-0 whitespace-nowrap text-[13px] font-semibold text-primary tabular">
              {selected.size} selected
            </span>
            <button
              type="button"
              onClick={() => router.push(`/chat?docs=${selectedIds.map(encodeURIComponent).join(",")}`)}
              disabled={!selectedDocs.some((doc) => doc.status === "ready")}
              className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-40"
            >
              <MessageSquarePlus className="size-4" />
              <span className="hidden sm:inline">Start chat</span>
              <span className="sm:hidden">Chat</span>
            </button>
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/compare?docs=${selectedDocs
                    .filter((doc) => doc.status === "ready")
                    .map((doc) => encodeURIComponent(doc.id))
                    .join(",")}`,
                )
              }
              disabled={selectedDocs.filter((doc) => doc.status === "ready").length < 2}
              title={selectedDocs.filter((doc) => doc.status === "ready").length < 2 ? "Select at least two ready PDFs to compare" : "Open comparison matrix"}
              className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3 text-[13px] font-semibold text-primary transition-colors hover:bg-fill-strong disabled:opacity-40"
            >
              <GitCompareArrows className="size-4" />
              <span className="hidden md:inline">Compare</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkMoveOpen(true)}
              className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3 text-[13px] font-semibold text-primary transition-colors hover:bg-fill-strong"
            >
              {bulkBusy === "move" ? <Spinner className="size-4" /> : <FolderInput className="size-4" />}
              <span className="hidden md:inline">Move</span>
            </button>
            <button
              type="button"
              onClick={() => void bulkReindex()}
              disabled={bulkBusy !== null}
              className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3 text-[13px] font-semibold text-primary transition-colors hover:bg-fill-strong disabled:opacity-40"
            >
              {bulkBusy === "reindex" ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />}
              <span className="hidden md:inline">Re-index</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteRequest(
                  selectedIds.length === 1
                    ? { ids: selectedIds, title: selectedDocs[0]?.title }
                    : { ids: selectedIds },
                )
              }
              className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-danger-soft px-3 text-[13px] font-semibold text-danger transition-colors hover:brightness-95"
            >
              <Trash2 className="size-4" />
              <span className="hidden md:inline">Delete</span>
            </button>
            <span className="mx-0.5 h-5 w-px shrink-0 bg-separator" aria-hidden />
            <button
              type="button"
              aria-label="Clear selection"
              onClick={() => setSelected(new Set())}
              className="press grid size-9 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Single-document dialogs */}
      <RenameDocumentDialog
        open={dialog?.kind === "rename"}
        doc={dialog?.doc ?? null}
        onClose={() => setDialog(null)}
        onChanged={handleDocChanged}
      />
      <TagsDocumentDialog
        open={dialog?.kind === "tags"}
        doc={dialog?.doc ?? null}
        onClose={() => setDialog(null)}
        onChanged={handleDocChanged}
      />
      <MoveDocumentDialog
        open={dialog?.kind === "move"}
        doc={dialog?.doc ?? null}
        collections={collections}
        onClose={() => setDialog(null)}
        onChanged={handleDocChanged}
      />
      <DocumentDetailsDialog
        open={dialog?.kind === "details"}
        doc={dialog?.doc ?? null}
        onClose={() => setDialog(null)}
        onChanged={handleDocChanged}
      />
      <UnlockDocumentDialog
        open={dialog?.kind === "unlock"}
        doc={dialog?.doc ?? null}
        onClose={() => setDialog(null)}
        onChanged={handleDocChanged}
      />
      <BulkMoveDialog
        open={bulkMoveOpen}
        onClose={() => setBulkMoveOpen(false)}
        count={selectedIds.length}
        collections={collections}
        onConfirm={bulkMove}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteRequest)}
        onClose={() => setDeleteRequest(null)}
        title={
          deleteRequest && deleteRequest.ids.length > 1
            ? `Delete ${deleteRequest.ids.length} PDFs?`
            : "Delete this PDF?"
        }
        description={
          <>
            {deleteRequest && deleteRequest.ids.length > 1
              ? "The selected PDFs, their indexed chunks, and their stored files will be permanently removed. Past citations to them will show as unavailable."
              : `${deleteRequest?.title ? `“${deleteRequest.title}” ` : "This PDF "}and its indexed chunks will be permanently removed. Past citations to it will show as unavailable.`}
          </>
        }
        confirmLabel={deleteRequest && deleteRequest.ids.length > 1 ? `Delete ${deleteRequest.ids.length} PDFs` : "Delete PDF"}
        tone="danger"
        onConfirm={confirmDelete}
      />

      {/* Preview */}
      <DocumentPreviewSheet
        documentId={previewDocId}
        open={Boolean(previewDocId)}
        onClose={closePreview}
        onChanged={() => void reloadAll(true)}
        onStartChat={(doc) => {
          closePreview();
          startChatWith(doc);
        }}
      />

      {/* New collection */}
      <CollectionDialog
        open={collectionDialogOpen}
        onClose={() => setCollectionDialogOpen(false)}
        onSaved={() => {
          void refreshCollections();
          notifyChanged();
        }}
      />
    </div>
  );
}

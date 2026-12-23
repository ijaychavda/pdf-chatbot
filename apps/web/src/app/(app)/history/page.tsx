"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  ChevronDown,
  CircleAlert,
  FileDown,
  FileText,
  FolderClosed,
  History as HistoryIcon,
  Library,
  MessageSquarePlus,
  MessageSquareText,
  PencilLine,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatDateTime, formatRelative, groupByDate, pluralize, stripMarkdown } from "@/lib/format";
import type { CollectionOut, ConversationCard, DocumentOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { ActionMenu, type MenuItemDef } from "@/components/ui/menu";
import { SegmentedControl } from "@/components/ui/segmented";
import { ConfirmDialog, PromptDialog } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

type HistoryFilter = "active" | "archived" | "all";
type HistorySort = "recent" | "oldest" | "title";

const PAGE_SIZE = 100;

interface Group {
  key: string;
  label: string;
  items: ConversationCard[];
}

function FilterSelect({
  value,
  onChange,
  options,
  label,
  icon,
  active,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  icon?: React.ReactNode;
  active: boolean;
}) {
  return (
    <div className="relative min-w-0">
      {icon ? (
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-faint [&>svg]:size-3.5">
          {icon}
        </span>
      ) : null}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-9 w-full cursor-pointer appearance-none truncate rounded-full border bg-surface pl-3 pr-8 text-[13px] font-medium text-primary outline-none transition-colors hover:bg-secondary focus:border-accent focus:shadow-[0_0_0_3.5px_var(--accent-soft)] sm:w-auto sm:max-w-[220px]",
          Boolean(icon) && "pl-8",
          active ? "border-accent/50 bg-accent-soft text-accent" : "border-separator",
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
    </div>
  );
}

function scopeLabel(item: ConversationCard): string {
  if (item.scope_mode === "all") return "All Library";
  if (item.scope_mode === "collection") return item.collection_name || "Collection";
  return pluralize(item.doc_count, "PDF");
}

function ScopeIcon({ item }: { item: ConversationCard }) {
  if (item.scope_mode === "all") return <Library className="size-3" />;
  if (item.scope_mode === "collection") return <FolderClosed className="size-3" />;
  return <FileText className="size-3" />;
}

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "conversation";
}

function HistorySkeleton() {
  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-9 w-48" />
          <Skeleton className="mt-2.5 h-4 w-64" />
        </div>
        <Skeleton className="hidden h-10 w-32 rounded-full lg:block" />
      </div>
      <Skeleton className="mt-6 h-11 w-full rounded-full" />
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-9 w-56 rounded-full" />
        <Skeleton className="h-9 w-36 rounded-full" />
        <Skeleton className="h-9 w-36 rounded-full" />
      </div>
      <Skeleton className="mt-7 h-4 w-24" />
      <div className="mt-2.5 space-y-2.5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-[18px] bg-surface px-4 py-3.5 shadow-card dark:border dark:border-white/[0.06]"
          >
            <Skeleton className="size-10 shrink-0 rounded-[12px]" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="mt-2 h-3 w-4/5" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { dataVersion, bumpDataVersion } = useUpload();

  const [items, setItems] = useState<ConversationCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("active");
  const [collectionId, setCollectionId] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [sort, setSort] = useState<HistorySort>("recent");

  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [documents, setDocuments] = useState<DocumentOut[]>([]);

  const [renameTarget, setRenameTarget] = useState<ConversationCard | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConversationCard | null>(null);
  const [exporting, setExporting] = useState<{ id: string; format: "md" | "txt" | "pdf" } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const seqRef = useRef(0);
  const loadedOnceRef = useRef(false);

  // Debounce search input.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load filter option sources once (and after library changes).
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.collections.list(), api.documents.list({ sort: "name", limit: 200 })]).then(
      ([collectionsRes, documentsRes]) => {
        if (cancelled) return;
        if (collectionsRes.status === "fulfilled") setCollections(collectionsRes.value.items);
        if (documentsRes.status === "fulfilled") setDocuments(documentsRes.value.items);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [dataVersion]);

  const fetchPage = useCallback(
    async (offset: number) => {
      return api.conversations.list({
        search: search || undefined,
        filter,
        collection_id: collectionId || undefined,
        document_id: documentId || undefined,
        sort,
        limit: PAGE_SIZE,
        offset,
      });
    },
    [collectionId, documentId, filter, search, sort],
  );

  // Reload list whenever filters or workspace data change.
  useEffect(() => {
    const seq = ++seqRef.current;
    const isFirst = !loadedOnceRef.current;
    setLoading(true);
    fetchPage(0)
      .then((res) => {
        if (seq !== seqRef.current) return;
        setItems(res.items);
        setTotal(res.total);
        setLoadError(null);
        loadedOnceRef.current = true;
        setLoadedOnce(true);
      })
      .catch((err) => {
        if (seq !== seqRef.current) return;
        if (!loadedOnceRef.current) setLoadError(errorMessage(err));
        else toast.error("Couldn't refresh history", errorMessage(err));
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false);
      });
  }, [fetchPage, dataVersion, reloadKey, toast]);

  const loadMore = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const seq = seqRef.current;
    try {
      const res = await fetchPage(items.length);
      if (seq !== seqRef.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...res.items.filter((item) => !seen.has(item.id))];
      });
      setTotal(res.total);
    } catch (err) {
      toast.error("Couldn't load more conversations", errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, items.length, loadingMore, toast]);

  const hasActiveFilters =
    Boolean(searchInput.trim()) || filter !== "active" || Boolean(collectionId) || Boolean(documentId) || sort !== "recent";

  const clearFilters = useCallback(() => {
    setSearchInput("");
    setSearch("");
    setFilter("active");
    setCollectionId("");
    setDocumentId("");
    setSort("recent");
  }, []);

  const groups = useMemo<Group[]>(() => {
    if (sort === "title") {
      return items.length > 0 ? [{ key: "all", label: "All Conversations", items }] : [];
    }
    return groupByDate(items, (item) => item.last_msg_at || item.created_at, { pinned: true });
  }, [items, sort]);

  /* ------------------------------------------------------------ actions */

  const handleTogglePin = useCallback(
    async (item: ConversationCard) => {
      const nextPinned = !item.is_pinned;
      setBusyId(item.id);
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, is_pinned: nextPinned } : entry)));
      try {
        await api.conversations.update(item.id, { is_pinned: nextPinned });
        toast.success(nextPinned ? "Chat pinned" : "Chat unpinned", item.title);
        bumpDataVersion();
      } catch (err) {
        setItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, is_pinned: item.is_pinned } : entry)),
        );
        toast.error("Couldn't update chat", errorMessage(err));
      } finally {
        setBusyId(null);
      }
    },
    [bumpDataVersion, toast],
  );

  const handleToggleArchive = useCallback(
    async (item: ConversationCard) => {
      const nextArchived = !item.is_archived;
      setBusyId(item.id);
      try {
        await api.conversations.update(item.id, { is_archived: nextArchived });
        toast.success(
          nextArchived ? "Chat archived" : "Chat restored",
          nextArchived ? "Find it any time under the Archived filter." : item.title,
        );
        bumpDataVersion();
      } catch (err) {
        toast.error("Couldn't update chat", errorMessage(err));
      } finally {
        setBusyId(null);
      }
    },
    [bumpDataVersion, toast],
  );

  const handleExport = useCallback(
    async (item: ConversationCard, format: "md" | "txt" | "pdf") => {
      setExporting({ id: item.id, format });
      try {
        const { blob, filename } = await api.conversations.export(item.id, format);
        triggerBlobDownload(blob, filename || `${slugify(item.title)}.${format}`);
        toast.success(`Exported as ${format.toUpperCase()}`, item.title);
      } catch (err) {
        toast.error("Export failed", errorMessage(err));
      } finally {
        setExporting(null);
      }
    },
    [toast],
  );

  const handleRename = useCallback(
    async (title: string) => {
      if (!renameTarget) return;
      try {
        await api.conversations.update(renameTarget.id, { title });
        setItems((prev) => prev.map((entry) => (entry.id === renameTarget.id ? { ...entry, title } : entry)));
        toast.success("Chat renamed");
        setRenameTarget(null);
        bumpDataVersion();
      } catch (err) {
        toast.error("Couldn't rename chat", errorMessage(err));
        throw err;
      }
    },
    [bumpDataVersion, renameTarget, toast],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await api.conversations.remove(deleteTarget.id);
      setItems((prev) => prev.filter((entry) => entry.id !== deleteTarget.id));
      setTotal((value) => Math.max(0, value - 1));
      toast.success("Conversation deleted", deleteTarget.title);
      setDeleteTarget(null);
      bumpDataVersion();
    } catch (err) {
      toast.error("Couldn't delete conversation", errorMessage(err));
      throw err;
    }
  }, [bumpDataVersion, deleteTarget, toast]);

  const menuFor = (item: ConversationCard): MenuItemDef[] => {
    const isExporting = Boolean(exporting && exporting.id === item.id);
    return [
      { label: "Open chat", icon: MessageSquareText, onClick: () => router.push(`/chat/${item.id}`) },
      { label: "Rename", icon: PencilLine, onClick: () => setRenameTarget(item) },
      {
        label: item.is_pinned ? "Unpin" : "Pin to top",
        icon: item.is_pinned ? PinOff : Pin,
        disabled: busyId === item.id,
        onClick: () => void handleTogglePin(item),
      },
      {
        label: item.is_archived ? "Unarchive" : "Archive",
        icon: item.is_archived ? ArchiveRestore : Archive,
        disabled: busyId === item.id,
        onClick: () => void handleToggleArchive(item),
      },
      {
        label: exporting?.id === item.id && exporting.format === "md" ? "Exporting Markdown…" : "Export as Markdown",
        icon: FileDown,
        separatorBefore: true,
        disabled: Boolean(exporting),
        onClick: () => void handleExport(item, "md"),
      },
      {
        label: exporting?.id === item.id && exporting.format === "txt" ? "Exporting text…" : "Export as Text",
        icon: FileDown,
        disabled: Boolean(exporting),
        onClick: () => void handleExport(item, "txt"),
      },
      {
        label: exporting?.id === item.id && exporting.format === "pdf" ? "Exporting PDF…" : "Export as PDF",
        icon: FileDown,
        disabled: Boolean(exporting) || isExporting,
        onClick: () => void handleExport(item, "pdf"),
      },
      {
        label: "Delete",
        icon: Trash2,
        tone: "danger",
        separatorBefore: true,
        disabled: busyId === item.id,
        onClick: () => setDeleteTarget(item),
      },
    ];
  };

  /* ------------------------------------------------------------ render */

  if (!loadedOnce && loading) return <HistorySkeleton />;

  if (!loadedOnce && loadError) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load your history"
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

  const totalLabel =
    total === 1 ? "1 conversation" : `${total.toLocaleString()} conversations`;
  // Empty result caused only by switching to the Archived tab (no search/collection/PDF filters).
  const emptyArchivedOnly =
    filter === "archived" && !search && !collectionId && !documentId && sort === "recent";

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">History</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            {loading && !loadedOnce ? "Loading conversations…" : `${totalLabel}${search ? " matching your search" : ""}`}
            <span className="mx-1.5 text-faint">·</span>
            Search every question, answer, and cited PDF
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/chat"
            className="press hidden h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover sm:inline-flex"
          >
            <Plus className="size-4" strokeWidth={2.6} />
            New chat
          </Link>
          <HeaderActions className="hidden lg:flex" />
        </div>
      </header>

      {/* Search + filters */}
      <section className="mt-5 sm:mt-6" aria-label="Search and filter history">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-faint" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search conversation titles, questions, answers, or PDF names…"
            aria-label="Search conversations"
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

        <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedControl<HistoryFilter>
            value={filter}
            onChange={setFilter}
            size="md"
            ariaLabel="Filter by status"
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
              { value: "all", label: "All" },
            ]}
            className="self-start"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:justify-end">
            <FilterSelect
              label="Filter by collection"
              value={collectionId}
              onChange={setCollectionId}
              active={Boolean(collectionId)}
              icon={<FolderClosed />}
              options={[
                { value: "", label: "All collections" },
                ...collections.map((collection) => ({ value: collection.id, label: collection.name })),
              ]}
            />
            <FilterSelect
              label="Filter by PDF"
              value={documentId}
              onChange={setDocumentId}
              active={Boolean(documentId)}
              icon={<FileText />}
              options={[
                { value: "", label: "All PDFs" },
                ...documents.map((doc) => ({ value: doc.id, label: doc.title })),
              ]}
            />
            <FilterSelect
              label="Sort conversations"
              value={sort}
              onChange={(value) => setSort(value as HistorySort)}
              active={sort !== "recent"}
              options={[
                { value: "recent", label: "Sort: Recent" },
                { value: "oldest", label: "Sort: Oldest" },
                { value: "title", label: "Sort: Title A–Z" },
              ]}
            />
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="press inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Results */}
      <section className="mt-6" aria-label="Conversations" aria-busy={loading}>
        {loading && items.length > 0 ? (
          <div className="mb-3 flex items-center gap-2 px-1 text-[12.5px] font-medium text-accent">
            <span className="size-3.5 animate-spin rounded-full border-2 border-accent/30 border-t-accent" aria-hidden />
            Updating results…
          </div>
        ) : null}

        {!loading && items.length === 0 ? (
          hasActiveFilters ? (
            <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
              <EmptyState
                icon={emptyArchivedOnly ? <Archive /> : <Search />}
                title={emptyArchivedOnly ? "No archived conversations" : "No conversations match your filters"}
                description={
                  emptyArchivedOnly
                    ? "Archive chats you're done with to keep your active history tidy. Archived chats keep all their messages and citations."
                    : search
                      ? `We couldn't find any chats matching “${search}”. Try a different keyword or broaden the filters.`
                      : "Try switching the status filter, choosing a different collection or PDF, or resetting the filters."
                }
                action={
                  emptyArchivedOnly ? (
                    <Button
                      variant="secondary"
                      leftIcon={<HistoryIcon className="size-4" />}
                      onClick={() => setFilter("active")}
                    >
                      View active chats
                    </Button>
                  ) : (
                    <Button variant="secondary" leftIcon={<RotateCcw className="size-4" />} onClick={clearFilters}>
                      Reset filters
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
              <EmptyState
                icon={<MessageSquareText />}
                title="No conversations yet"
                description="Ask your first question across your PDFs. Every chat is saved here with its sources, so you can pick it back up any time."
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
          <div className="space-y-6">
            {groups.map((group) => (
              <div key={group.key}>
                <div className="mb-2 flex items-center gap-2 px-1">
                  {group.key === "pinned" ? <Pin className="size-3.5 text-accent" /> : null}
                  <h2
                    className={cn(
                      "text-[12.5px] font-semibold uppercase tracking-[0.06em]",
                      group.key === "pinned" ? "text-accent" : "text-faint",
                    )}
                  >
                    {group.label}
                  </h2>
                  <span className="rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-faint tabular">
                    {group.items.length}
                  </span>
                  <span className="ml-1 h-px flex-1 bg-separator" aria-hidden />
                </div>

                <div className="overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
                  <div className="divide-y divide-separator">
                    {group.items.map((item) => {
                      const isBusy = busyId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "group flex items-center gap-1.5 px-2.5 py-3 transition-colors hover:bg-fill/40 sm:gap-2 sm:px-4",
                            item.is_pinned && !item.is_archived && "bg-accent-soft/20",
                            isBusy && "opacity-70",
                          )}
                        >
                          <Link
                            href={`/chat/${item.id}`}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                          >
                            <span
                              className={cn(
                                "grid size-10 shrink-0 place-items-center rounded-[12px]",
                                item.is_archived ? "bg-fill text-faint" : "bg-accent-soft text-accent",
                              )}
                            >
                              <MessageSquareText className="size-[18px]" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                {item.is_pinned ? (
                                  <Pin className="size-3.5 shrink-0 fill-current text-accent" aria-label="Pinned" />
                                ) : null}
                                <span className="truncate text-[14.5px] font-semibold tracking-[-0.008em] text-primary transition-colors group-hover:text-accent">
                                  {item.title}
                                </span>
                                {item.is_archived ? (
                                  <Badge tone="warning" className="shrink-0">
                                    Archived
                                  </Badge>
                                ) : null}
                              </span>
                              <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                                {item.last_message_preview
                                  ? stripMarkdown(item.last_message_preview)
                                  : "No messages yet — continue this chat to ask a question."}
                              </span>
                              <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-faint">
                                <span className="inline-flex items-center gap-1">
                                  <ScopeIcon item={item} />
                                  <span className="max-w-[170px] truncate">{scopeLabel(item)}</span>
                                </span>
                                <span aria-hidden>·</span>
                                <span className="tabular">{pluralize(item.message_count, "message")}</span>
                                <span aria-hidden>·</span>
                                <span className="tabular" title={formatDateTime(item.last_msg_at || item.created_at)}>
                                  {formatRelative(item.last_msg_at || item.created_at) || "Just now"}
                                </span>
                                {item.is_archived ? null : item.message_count === 0 ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span className="font-medium text-accent">No messages yet</span>
                                  </>
                                ) : null}
                              </span>
                            </span>
                          </Link>

                          <span className="hidden shrink-0 items-center gap-1 text-[11.5px] text-faint xl:flex">
                            <Bookmark className="size-3.5" />
                            <span className="tabular">{formatRelative(item.last_msg_at || item.created_at)}</span>
                          </span>

                          <ActionMenu items={menuFor(item)} label={`Actions for ${item.title}`} width={232} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}

            {items.length < total ? (
              <div className="flex justify-center">
                <Button variant="secondary" onClick={() => void loadMore()} loading={loadingMore}>
                  Load more conversations ({items.length} of {total})
                </Button>
              </div>
            ) : (
              <p className="px-1 text-center text-[12px] text-faint">
                {items.length === 1 ? "1 conversation" : `${items.length} conversations`} shown
                {hasActiveFilters ? " · filters applied" : ""}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Rename dialog */}
      <PromptDialog
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename conversation"
        description="Give this chat a short, recognizable title."
        label="Title"
        initialValue={renameTarget?.title ?? ""}
        placeholder="e.g. Q3 contract risk review"
        confirmLabel="Save title"
        maxLength={240}
        onSubmit={handleRename}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this conversation?"
        description={
          <>
            <span className="font-semibold text-primary">“{deleteTarget?.title}”</span> and all of its messages and
            citations will be permanently deleted. Saved answers stay in your notebook.
          </>
        }
        confirmLabel="Delete chat"
        tone="danger"
        onConfirm={handleDelete}
      />
    </div>
  );
}

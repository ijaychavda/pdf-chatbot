"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  FolderClosed,
  FolderPlus,
  Library,
  Loader2,
  Search,
  TriangleAlert,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut, ScopeMode } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { SegmentedControl } from "@/components/ui/segmented";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { DocumentIconTile } from "@/components/pdf/pdf-card";

export interface ScopeSelection {
  scope_mode: ScopeMode;
  collection_id: string | null;
  document_ids: string[];
}

interface ScopePickerSheetProps {
  open: boolean;
  onClose: () => void;
  initial: ScopeSelection;
  onApply: (selection: ScopeSelection) => Promise<void> | void;
  title?: string;
  description?: string;
  applyLabel?: string;
}

function normalizeInitial(initial: ScopeSelection): ScopeSelection {
  return {
    scope_mode: initial.scope_mode,
    collection_id: initial.collection_id ?? null,
    document_ids: Array.from(new Set(initial.document_ids ?? [])),
  };
}

export function ScopePickerSheet({
  open,
  onClose,
  initial,
  onApply,
  title = "Choose chat sources",
  description = "Pick which PDFs the assistant can search. Every answer will cite pages only from these documents.",
  applyLabel = "Use these sources",
}: ScopePickerSheetProps) {
  const [tab, setTab] = useState<ScopeMode>("all");
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  // Reset local state and reload available sources every time the sheet opens.
  useEffect(() => {
    if (!open) return;
    const next = normalizeInitial(initial);
    setTab(next.scope_mode);
    setCollectionId(next.collection_id);
    setSelected(new Set(next.document_ids));
    setSearch("");
    setError(null);
    setBusy(false);
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    Promise.allSettled([api.documents.list({ status: "ready", sort: "newest", limit: 200 }), api.collections.list()])
      .then(([docsRes, colRes]) => {
        if (seq !== requestSeq.current) return;
        const readyDocs = docsRes.status === "fulfilled" ? docsRes.value.items : [];
        const cols = colRes.status === "fulfilled" ? colRes.value.items : [];
        if (docsRes.status === "rejected" || colRes.status === "rejected") {
          setLoadError("Some of your sources couldn't be loaded. Please try again.");
        }
        setDocs(readyDocs);
        setCollections(cols);
        setSelected((prev) => {
          const valid = new Set(readyDocs.map((doc) => doc.id));
          return new Set(Array.from(prev).filter((id) => valid.has(id)));
        });
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the collection choice valid after collections load.
  useEffect(() => {
    if (loading) return;
    if (tab === "collection" && collectionId && !collections.some((c) => c.id === collectionId)) {
      const firstReady = collections.find((c) => c.ready_count > 0) ?? collections[0];
      setCollectionId(firstReady?.id ?? null);
    }
  }, [loading, tab, collectionId, collections]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.original_name.toLowerCase().includes(q) ||
        doc.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        (doc.collection_name || "").toLowerCase().includes(q),
    );
  }, [docs, search]);

  const toggleDoc = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectedCollection = collections.find((collection) => collection.id === collectionId) ?? null;
  const selectedCount = selected.size;

  const canApply =
    !loading &&
    !busy &&
    (tab === "all" ? docs.length > 0 : tab === "collection" ? Boolean(selectedCollection && selectedCollection.ready_count > 0) : selectedCount > 0);

  const handleApply = async () => {
    if (!canApply) return;
    setBusy(true);
    setError(null);
    try {
      const payload: ScopeSelection = {
        scope_mode: tab,
        collection_id: tab === "collection" ? collectionId : null,
        document_ids: tab === "selected" ? Array.from(selected) : [],
      };
      await onApply(payload);
      onClose();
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
      title={title}
      description={description}
      size="lg"
      className="sm:h-[min(82dvh,720px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      footer={
        <>
          <span className="mr-auto hidden text-[12.5px] text-muted sm:inline">
            {tab === "all"
              ? `${pluralize(docs.length, "ready PDF")} in scope`
              : tab === "collection"
                ? selectedCollection
                  ? `${selectedCollection.name} · ${pluralize(selectedCollection.ready_count, "ready PDF")}`
                  : "Choose a collection"
                : `${pluralize(selectedCount, "PDF")} selected`}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void handleApply()} loading={busy} disabled={!canApply}>
            {applyLabel}
          </Button>
        </>
      }
    >
      <div className="border-b border-separator px-5 pb-4 sm:px-6">
        <SegmentedControl
          fullWidth
          size="lg"
          ariaLabel="Scope type"
          value={tab}
          onChange={(value) => {
            setTab(value);
            setError(null);
          }}
          options={[
            { value: "all", label: "All Library", icon: <Library /> },
            { value: "collection", label: "Collection", icon: <FolderClosed /> },
            { value: "selected", label: "Pick PDFs", icon: <Check /> },
          ]}
        />
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted">
            <Loader2 className="size-5 animate-spin text-accent" />
            <span className="text-[13px] font-medium">Loading your PDFs…</span>
          </div>
        ) : loadError && docs.length === 0 && collections.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-[15px] bg-danger-soft text-danger">
              <TriangleAlert className="size-5" />
            </span>
            <p className="text-[14px] font-semibold text-primary">{loadError}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => {
                // Re-open cycle triggers a reload with the same initial selection.
                const next = normalizeInitial(initial);
                setTab(next.scope_mode);
                setCollectionId(next.collection_id);
                setSelected(new Set(next.document_ids));
                setLoadError(null);
                setLoading(true);
                const seq = ++requestSeq.current;
                Promise.allSettled([api.documents.list({ status: "ready", sort: "newest", limit: 200 }), api.collections.list()])
                  .then(([docsRes, colRes]) => {
                    if (seq !== requestSeq.current) return;
                    if (docsRes.status === "fulfilled") setDocs(docsRes.value.items);
                    if (colRes.status === "fulfilled") setCollections(colRes.value.items);
                  })
                  .finally(() => {
                    if (seq === requestSeq.current) setLoading(false);
                  });
              }}
            >
              Try again
            </Button>
          </div>
        ) : tab === "all" ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-[16px] border border-accent/25 bg-accent-soft/60 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent text-on-accent">
                <Library className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-semibold text-primary">Search your entire library</p>
                <p className="mt-1 text-[13px] leading-relaxed text-secondary">
                  {docs.length > 0
                    ? `All ${pluralize(docs.length, "ready PDF")} will be searchable. New PDFs you add later are automatically included.`
                    : "You don't have any ready PDFs yet. Upload one in your library first."}
                </p>
              </div>
              {docs.length > 0 ? <Check className="mt-1 size-5 shrink-0 text-accent" strokeWidth={2.6} /> : null}
            </div>
            {docs.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {docs.slice(0, 12).map((doc) => (
                  <span
                    key={doc.id}
                    className="inline-flex max-w-[220px] items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-muted"
                  >
                    <span className="truncate">{doc.title}</span>
                  </span>
                ))}
                {docs.length > 12 ? (
                  <span className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-faint">
                    +{docs.length - 12} more
                  </span>
                ) : null}
              </div>
            ) : (
              <Link
                href="/library"
                onClick={onClose}
                className="press inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-[13px] font-semibold text-on-accent hover:bg-accent-hover"
              >
                Go to Library to upload
              </Link>
            )}
          </div>
        ) : tab === "collection" ? (
          <div className="space-y-1.5">
            {collections.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <span className="mb-3 grid size-12 place-items-center rounded-[15px] bg-accent-soft text-accent">
                  <FolderPlus className="size-5" />
                </span>
                <p className="text-[14.5px] font-semibold text-primary">No collections yet</p>
                <p className="mt-1 max-w-[300px] text-[13px] leading-relaxed text-muted">
                  Group related PDFs into a collection in your library, then chat with the whole group in one click.
                </p>
                <Link
                  href="/library"
                  onClick={onClose}
                  className="press mt-4 inline-flex h-9 items-center rounded-full bg-accent px-4 text-[13px] font-semibold text-on-accent hover:bg-accent-hover"
                >
                  Open Library
                </Link>
              </div>
            ) : (
              collections.map((collection) => {
                const active = collection.id === collectionId;
                const empty = collection.ready_count === 0;
                return (
                  <button
                    key={collection.id}
                    type="button"
                    onClick={() => setCollectionId(collection.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
                      active ? "border-accent bg-accent-soft" : "border-transparent bg-secondary hover:bg-fill/70",
                    )}
                  >
                    <CollectionGlyph color={collection.color} icon={collection.icon} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-primary">{collection.name}</span>
                        {empty ? (
                          <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-[10.5px] font-semibold text-warning">
                            No ready PDFs
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted tabular">
                        {pluralize(collection.ready_count, "ready PDF")} · {pluralize(collection.page_count, "page")}
                      </span>
                    </span>
                    {active ? <Check className="size-[18px] shrink-0 text-accent" strokeWidth={2.6} /> : null}
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search ready PDFs…"
                  aria-label="Search ready PDFs"
                  className="h-9 w-full rounded-[11px] border border-separator bg-secondary pl-9 pr-3 text-[13.5px] text-primary outline-none transition-shadow placeholder:text-faint focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3.5px_var(--accent-soft)]"
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelected(new Set(docs.map((doc) => doc.id)))}
                  disabled={docs.length === 0}
                  className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-accent hover:bg-accent-soft disabled:opacity-40"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  disabled={selectedCount === 0}
                  className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-muted hover:bg-fill hover:text-primary disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
            </div>

            {docs.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <span className="mb-3 grid size-12 place-items-center rounded-[15px] bg-accent-soft text-accent">
                  <Library className="size-5" />
                </span>
                <p className="text-[14.5px] font-semibold text-primary">No ready PDFs yet</p>
                <p className="mt-1 max-w-[300px] text-[13px] leading-relaxed text-muted">
                  Upload PDFs in your library. Once indexing finishes, they&apos;ll show up here.
                </p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-muted">No ready PDFs match “{search.trim()}”.</div>
            ) : (
              <div className="mt-3 space-y-1">
                {filteredDocs.map((doc) => {
                  const active = selected.has(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      role="checkbox"
                      aria-checked={active}
                      onClick={() => toggleDoc(doc.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[13px] border px-2.5 py-2 text-left transition-colors",
                        active ? "border-accent/40 bg-accent-soft" : "border-transparent hover:bg-fill/60",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-[20px] shrink-0 place-items-center rounded-[6px] border-[1.5px] transition-colors",
                          active ? "border-accent bg-accent text-on-accent" : "border-separator-strong bg-surface text-transparent",
                        )}
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                      <DocumentIconTile doc={doc} className="size-9 rounded-[10px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-primary">{doc.title}</span>
                        <span className="mt-0.5 block truncate text-[12px] text-muted tabular">
                          {doc.page_count ? pluralize(doc.page_count, "page") : "Pages pending"}
                          {doc.collection_name ? ` · ${doc.collection_name}` : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error ? <p className="mt-4 rounded-[12px] bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

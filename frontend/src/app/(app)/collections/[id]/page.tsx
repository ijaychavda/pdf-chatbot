"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronLeft,
  CircleAlert,
  MessageSquareText,
  PencilLine,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage, formatDateTime, formatNumber, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut } from "@/lib/types";
import { useUpload } from "@/components/providers/upload-provider";
import { useToast } from "@/components/providers/toast-provider";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { DocumentsExplorer } from "@/components/documents/documents-explorer";
import { HeaderActions } from "@/components/layout/header-actions";
import { Badge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/sheet";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

export default function CollectionDetailPage() {
  const params = useParams<{ id: string }>();
  const collectionId = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const router = useRouter();
  const { toast } = useToast();
  const { dataVersion, bumpDataVersion } = useUpload();

  const [collection, setCollection] = useState<CollectionOut | null>(null);
  const [documents, setDocuments] = useState<DocumentOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!collectionId) return;
      if (!silent) setLoading(true);
      try {
        const res = await api.collections.get(collectionId);
        setCollection(res.collection);
        setDocuments(res.documents);
        setError(null);
        setNotFound(false);
      } catch (err) {
        const message = errorMessage(err);
        if (!silent) {
          setError(message);
          const status = (err as { status?: number })?.status;
          if (status === 404) setNotFound(true);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [collectionId],
  );

  useEffect(() => {
    void load(false);
  }, [load, dataVersion]);

  const confirmDelete = async () => {
    if (!collection) return;
    try {
      await api.collections.remove(collection.id);
      toast.success("Collection deleted", `“${collection.name}” was removed. Its PDFs stay in your library.`);
      // Navigate away before bumping the shared data version — bumping here would re-trigger
      // this page's loader against the just-deleted collection and surface a 404.
      router.replace("/library");
    } catch (err) {
      toast.error("Couldn't delete collection", errorMessage(err));
    }
  };

  if (loading && !collection) {
    return (
      <div className="page-container pt-5 sm:pt-7">
        <Skeleton className="h-4 w-24" />
        <div className="mt-4 flex items-center gap-4">
          <Skeleton className="size-14 rounded-[16px]" />
          <div className="flex-1">
            <Skeleton className="h-8 w-56 max-w-full" />
            <Skeleton className="mt-2 h-4 w-72 max-w-full" />
          </div>
        </div>
        <Skeleton className="mt-6 h-[70px] w-full rounded-[20px]" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="aspect-[4/5] rounded-[18px]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !collection) {
    return (
      <div className="page-container pt-10">
        <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
          <EmptyState
            icon={<CircleAlert />}
            title={notFound ? "Collection not found" : "We couldn't load this collection"}
            description={
              notFound
                ? "It may have been deleted, or the link is incorrect."
                : error || "Please try again in a moment."
            }
            action={
              <>
                {!notFound ? (
                  <Button onClick={() => void load(false)} loading={loading}>
                    Try again
                  </Button>
                ) : null}
                <Link
                  href="/library"
                  className="press inline-flex h-10 items-center gap-2 rounded-[12px] bg-fill px-4 text-[14px] font-semibold text-primary hover:bg-fill-strong"
                >
                  <ChevronLeft className="size-4" />
                  Back to library
                </Link>
              </>
            }
          />
        </div>
      </div>
    );
  }

  const hasReady = collection.ready_count > 0;
  const readyDocs = documents.filter((doc) => doc.status === "ready");

  return (
    <div className="page-container pt-4 sm:pt-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/library"
          className="press inline-flex items-center gap-1 rounded-full py-1 pl-1 pr-2.5 text-[13px] font-semibold text-muted transition-colors hover:bg-fill hover:text-primary"
        >
          <ChevronLeft className="size-4" />
          Library
        </Link>
        <HeaderActions className="hidden lg:flex" />
      </div>

      {/* Collection header */}
      <header className="mt-3 overflow-hidden rounded-[24px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
        <div className="relative p-5 sm:p-6">
          <div
            className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-60 blur-3xl"
            style={{ backgroundColor: `${collection.color}26` }}
            aria-hidden
          />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
            <CollectionGlyph color={collection.color} icon={collection.icon} size="lg" className="size-16 rounded-[18px] [&>svg]:size-7" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-large-title break-words text-primary">{collection.name}</h1>
                <Badge tone={hasReady ? "success" : "gray"}>
                  {hasReady ? `${collection.ready_count} ready` : "No ready PDFs"}
                </Badge>
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted tabular">
                <span>{pluralize(collection.document_count, "PDF")}</span>
                <span className="text-faint">·</span>
                <span>{pluralize(collection.page_count, "page")}</span>
                <span className="text-faint">·</span>
                <span>Created {formatDateTime(collection.created_at)}</span>
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {hasReady ? (
                <Link
                  href={`/chat?collection=${collection.id}`}
                  className="press inline-flex h-10 items-center gap-2 rounded-[12px] bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-colors hover:bg-accent-hover"
                >
                  <MessageSquareText className="size-4" />
                  Chat with collection
                </Link>
              ) : (
                <span
                  title="Upload and index at least one PDF to chat with this collection"
                  className="inline-flex h-10 cursor-not-allowed items-center gap-2 rounded-[12px] bg-accent/40 px-4 text-[14px] font-semibold text-on-accent"
                >
                  <MessageSquareText className="size-4" />
                  Chat with collection
                </span>
              )}
              <Button variant="secondary" leftIcon={<PencilLine className="size-4" />} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete collection"
                title="Delete collection"
                onClick={() => setDeleteOpen(true)}
                className="text-faint hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>

          {readyDocs.length > 0 ? (
            <div className="relative mt-5 border-t border-separator pt-4">
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-faint">
                Included in this collection&apos;s chat scope
              </p>
              <div className="flex flex-wrap gap-1.5">
                {documents.slice(0, 8).map((doc) => (
                  <span
                    key={doc.id}
                    className={
                      doc.status === "ready"
                        ? "inline-flex max-w-[240px] items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent"
                        : "inline-flex max-w-[240px] items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-muted"
                    }
                  >
                    <span className="truncate">{doc.title}</span>
                    <span className="shrink-0 opacity-70 tabular">
                      {doc.page_count ? `${formatNumber(doc.page_count)}p` : doc.status}
                    </span>
                  </span>
                ))}
                {documents.length > 8 ? (
                  <span className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-muted">
                    +{documents.length - 8} more
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </header>

      <div className="mt-6">
        <DocumentsExplorer
          collectionId={collection.id}
          onChanged={bumpDataVersion}
        />
      </div>

      <CollectionDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        collection={collection}
        onSaved={(updated) => {
          setCollection(updated);
          bumpDataVersion();
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete “${collection.name}”?`}
        description={
          <>
            The collection folder will be deleted. Its {pluralize(collection.document_count, "PDF")} will remain in your
            library and won&apos;t be deleted. Chats scoped to this collection will need a new scope.
          </>
        }
        confirmLabel="Delete collection"
        tone="danger"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

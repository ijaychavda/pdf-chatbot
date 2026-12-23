"use client";

import { Suspense, useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FolderPlus } from "lucide-react";
import { useUpload } from "@/components/providers/upload-provider";
import { DocumentsExplorer } from "@/components/documents/documents-explorer";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";

function LibraryPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDocId = searchParams.get("doc");
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const { bumpDataVersion } = useUpload();

  const handlePreviewClose = useCallback(() => {
    if (searchParams.get("doc")) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("doc");
      const qs = next.toString();
      router.replace(qs ? `/library?${qs}` : "/library", { scroll: false });
    }
  }, [router, searchParams]);

  return (
    <div className="page-container pt-5 sm:pt-7">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-faint">Workspace</p>
          <h1 className="text-large-title text-primary">Library</h1>
          <p className="mt-1.5 max-w-[520px] text-[13.5px] leading-relaxed text-muted sm:text-[14px]">
            Every PDF you&apos;ve added, with live indexing status. Select documents to chat with them together, compare
            them, or organize them into collections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="tinted"
            size="md"
            className="hidden sm:inline-flex"
            leftIcon={<FolderPlus className="size-4" />}
            onClick={() => setCollectionDialogOpen(true)}
          >
            New collection
          </Button>
          <HeaderActions className="hidden lg:flex" />
        </div>
      </header>

      <div className="mt-6">
        <DocumentsExplorer
          initialDocId={initialDocId}
          onPreviewClose={handlePreviewClose}
          onChanged={bumpDataVersion}
        />
      </div>

      <CollectionDialog
        open={collectionDialogOpen}
        onClose={() => setCollectionDialogOpen(false)}
        onSaved={(collection) => {
          bumpDataVersion();
          router.push(`/collections/${collection.id}`);
        }}
      />
    </div>
  );
}

function LibraryFallback() {
  return (
    <div className="page-container pt-5 sm:pt-7">
      <Skeleton className="h-9 w-44" />
      <Skeleton className="mt-3 h-4 w-[420px] max-w-full" />
      <Skeleton className="mt-6 h-[70px] w-full rounded-[20px]" />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="aspect-[4/5] rounded-[18px]" />
        ))}
      </div>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<LibraryFallback />}>
      <LibraryPageInner />
    </Suspense>
  );
}

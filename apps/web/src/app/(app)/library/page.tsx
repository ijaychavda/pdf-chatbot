"use client";

import { Suspense, useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FolderPlus, Link2 } from "lucide-react";
import { useUpload } from "@/components/providers/upload-provider";
import { DocumentsExplorer } from "@/components/documents/documents-explorer";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { InlineError, Skeleton } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useToast } from "@/components/providers/toast-provider";

function LibraryPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDocId = searchParams.get("doc");
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlValue, setUrlValue] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const { bumpDataVersion } = useUpload();
  const { toast } = useToast();

  const importUrl = async () => {
    if (!urlValue.trim()) {
      setUrlError("Paste a public document URL.");
      return;
    }
    setUrlBusy(true);
    setUrlError(null);
    try {
      await api.documents.importUrl(urlValue.trim());
      toast.success("Import started", "The document is downloading and indexing.");
      setUrlValue("");
      setUrlOpen(false);
      bumpDataVersion();
    } catch (err) {
      setUrlError(errorMessage(err));
    } finally {
      setUrlBusy(false);
    }
  };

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
            variant="outline"
            size="md"
            leftIcon={<Link2 className="size-4" />}
            onClick={() => {
              setUrlError(null);
              setUrlOpen(true);
            }}
          >
            Import URL
          </Button>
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

      <Sheet
        open={urlOpen}
        onClose={() => !urlBusy && setUrlOpen(false)}
        title="Import from URL"
        description="Paste a public link to a PDF, DOCX, PPTX, XLSX, TXT, MD, or CSV file. Private and local network addresses are blocked."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUrlOpen(false)} disabled={urlBusy}>
              Cancel
            </Button>
            <Button loading={urlBusy} onClick={() => void importUrl()} leftIcon={<Link2 className="size-4" />}>
              Import document
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {urlError ? <InlineError message={urlError} /> : null}
          <div>
            <label htmlFor="import-url" className="mb-1.5 block text-[13px] font-medium text-muted">
              Document URL
            </label>
            <input
              id="import-url"
              type="url"
              className="input-base w-full"
              placeholder="https://example.com/report.pdf"
              value={urlValue}
              onChange={(event) => setUrlValue(event.target.value)}
              autoFocus
            />
          </div>
        </div>
      </Sheet>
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

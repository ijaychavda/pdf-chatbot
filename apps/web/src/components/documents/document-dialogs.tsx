"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  Check,
  Download,
  FolderClosed,
  FolderOpen,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatDateTime, formatNumber, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { StatusBadge } from "@/components/ui/status-badge";
import { CollectionGlyph } from "@/components/collections/collection-glyph";

interface BaseDialogProps {
  open: boolean;
  onClose: () => void;
  doc: DocumentOut | null;
  onChanged?: (doc?: DocumentOut) => void;
}

/* ------------------------------------------------------------------ Rename */

export function RenameDocumentDialog({ open, onClose, doc, onChanged }: BaseDialogProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !doc) return;
    setTitle(doc.title);
    setError(null);
    setBusy(false);
  }, [open, doc]);

  const submit = async () => {
    if (!doc || busy) return;
    const cleaned = title.trim();
    if (!cleaned) {
      setError("Title can't be empty.");
      return;
    }
    if (cleaned === doc.title) {
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.documents.update(doc.id, { title: cleaned });
      toast.success("Document renamed", cleaned);
      onChanged?.(res.document);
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
      title="Rename PDF"
      description="Give this document a clear display title. Citations and search use this name."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save title
          </Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="rename-doc-input" className="block text-[12.5px] font-medium text-muted">
          Document title
        </label>
        <input
          id="rename-doc-input"
          className="input-base"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
          maxLength={300}
          autoComplete="off"
          aria-invalid={error ? "true" : undefined}
        />
        {doc ? <p className="truncate text-[12px] text-faint">Original file: {doc.original_name}</p> : null}
        {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Tags */

function normalizeTag(raw: string): string {
  return raw
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9_\-/]/g, "")
    .slice(0, 24)
    .toLowerCase();
}

export function TagsDocumentDialog({ open, onClose, doc, onChanged }: BaseDialogProps) {
  const { toast } = useToast();
  const [tags, setTags] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !doc) return;
    setTags(doc.tags || []);
    setInput("");
    setError(null);
    setBusy(false);
  }, [open, doc]);

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (!tag) return;
    if (tags.includes(tag)) {
      setInput("");
      return;
    }
    if (tags.length >= 12) {
      setError("You can add up to 12 tags per PDF.");
      return;
    }
    setError(null);
    setTags((prev) => [...prev, tag]);
    setInput("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === "," || event.key === "Tab") {
      if (event.key === "Tab" && !input.trim()) return;
      if (input.trim()) {
        event.preventDefault();
        addTag(input);
      }
    } else if (event.key === "Backspace" && !input && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const submit = async () => {
    if (!doc || busy) return;
    const pending = normalizeTag(input);
    const finalTags = pending && !tags.includes(pending) ? [...tags, pending].slice(0, 12) : tags;
    setBusy(true);
    setError(null);
    try {
      const res = await api.documents.update(doc.id, { tags: finalTags });
      toast.success("Tags updated", finalTags.length ? finalTags.map((tag) => `#${tag}`).join(" ") : "No tags on this PDF");
      onChanged?.(res.document);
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
      title="Edit tags"
      description="Tags make PDFs easier to find in your library and the command palette."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save tags
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div
          className="flex min-h-[92px] cursor-text flex-wrap content-start items-start gap-1.5 rounded-[14px] border border-separator bg-secondary p-2.5 transition-colors focus-within:border-accent focus-within:bg-surface focus-within:shadow-[0_0_0_3.5px_var(--accent-soft)]"
          onClick={() => inputRef.current?.focus()}
        >
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-accent-soft pl-2.5 pr-1 text-[12.5px] font-semibold text-accent"
            >
              #{tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setTags((prev) => prev.filter((item) => item !== tag));
                }}
                className="press grid size-5 place-items-center rounded-full hover:bg-accent hover:text-on-accent"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => {
              const value = event.target.value;
              if (value.includes(",")) {
                const [first, ...rest] = value.split(",");
                addTag(first);
                setInput(rest.join(","));
              } else {
                setInput(value);
              }
            }}
            onKeyDown={onKeyDown}
            placeholder={tags.length === 0 ? "Add tags, e.g. finance, 2026…" : "Add another…"}
            maxLength={32}
            autoComplete="off"
            aria-label="Add a tag"
            className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-[13.5px] text-primary outline-none placeholder:text-faint"
          />
        </div>
        <p className="text-[12px] leading-relaxed text-faint">
          Press <span className="font-semibold text-muted">Enter</span> or comma to add a tag. Tags are lowercase and
          can include letters, numbers, and dashes.
        </p>
        {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Move */

export function MoveDocumentDialog({
  open,
  onClose,
  doc,
  onChanged,
  collections,
  onCreateCollection,
}: BaseDialogProps & { collections: CollectionOut[]; onCreateCollection?: () => void }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !doc) return;
    setSelected(doc.collection_id);
    setError(null);
    setBusy(false);
  }, [open, doc]);

  const submit = async () => {
    if (!doc || busy) return;
    if (selected === doc.collection_id) {
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.documents.update(doc.id, { collection_id: selected });
      const target = collections.find((item) => item.id === selected);
      toast.success(target ? `Moved to ${target.name}` : "Removed from collection", doc.title);
      onChanged?.(res.document);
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
      title="Move to collection"
      description={doc ? `Choose where “${doc.title}” should live.` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy} disabled={selected === (doc?.collection_id ?? null)}>
            Move PDF
          </Button>
        </>
      }
    >
      <div className="space-y-1.5" role="radiogroup" aria-label="Collections">
        <button
          type="button"
          role="radio"
          aria-checked={selected === null}
          onClick={() => setSelected(null)}
          className={cn(
            "flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
            selected === null
              ? "border-accent bg-accent-soft"
              : "border-transparent bg-secondary hover:bg-fill/70",
          )}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-fill text-muted">
            <FolderOpen className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-primary">No collection</span>
            <span className="block text-[12px] text-muted">Keep it loose in your library</span>
          </span>
          {selected === null ? <Check className="size-[18px] shrink-0 text-accent" strokeWidth={2.6} /> : null}
        </button>
        {collections.map((collection) => {
          const active = selected === collection.id;
          return (
            <button
              key={collection.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelected(collection.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
                active ? "border-accent bg-accent-soft" : "border-transparent bg-secondary hover:bg-fill/70",
              )}
            >
              <CollectionGlyph color={collection.color} icon={collection.icon} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-primary">{collection.name}</span>
                <span className="block text-[12px] text-muted tabular">
                  {pluralize(collection.document_count, "PDF")} · {pluralize(collection.page_count, "page")}
                </span>
              </span>
              {active ? <Check className="size-[18px] shrink-0 text-accent" strokeWidth={2.6} /> : null}
            </button>
          );
        })}
        {onCreateCollection ? (
          <button
            type="button"
            onClick={onCreateCollection}
            className="press flex w-full items-center gap-2.5 rounded-[14px] border border-dashed border-separator-strong px-3 py-2.5 text-[13.5px] font-semibold text-accent transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <span className="grid size-9 place-items-center rounded-[11px] bg-accent-soft">
              <FolderClosed className="size-[18px]" />
            </span>
            New collection…
          </button>
        ) : null}
        {error ? <p className="pt-1 text-[13px] font-medium text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Unlock */

export function UnlockDocumentDialog({ open, onClose, doc, onChanged }: BaseDialogProps) {
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setShow(false);
    setError(null);
    setBusy(false);
  }, [open, doc]);

  const submit = async () => {
    if (!doc || busy) return;
    if (!password) {
      setError("Enter the PDF password to unlock it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.documents.unlock(doc.id, password);
      toast.success("PDF unlocked", "Indexing will begin in a moment.");
      onChanged?.(res.document);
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
      title="Unlock PDF"
      description={doc ? `Enter the password for “${doc.title}”. It's only used in memory to decrypt and index the file.` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button leftIcon={<KeyRound className="size-4" />} onClick={() => void submit()} loading={busy}>
            Unlock &amp; index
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
        <div className="flex items-start gap-3 rounded-[14px] bg-warning-soft p-3.5">
          <LockKeyhole className="mt-0.5 size-[18px] shrink-0 text-warning" />
          <p className="text-[12.5px] leading-relaxed text-secondary">
            The password isn&apos;t stored. If it&apos;s correct, the PDF is re-queued for parsing, OCR if needed, and
            indexing.
          </p>
        </div>
        <div>
          <label htmlFor="unlock-pdf-password" className="mb-1.5 block text-[12.5px] font-medium text-muted">
            PDF password
          </label>
          <div className="relative">
            <input
              id="unlock-pdf-password"
              type={show ? "text" : "password"}
              className="input-base pr-16"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter password"
              autoComplete="off"
              autoFocus
              aria-invalid={error ? "true" : undefined}
            />
            <button
              type="button"
              onClick={() => setShow((value) => !value)}
              className="press absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent-soft"
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Details */

export function DocumentDetailsDialog({
  open,
  onClose,
  doc,
  onChanged,
}: BaseDialogProps) {
  const { toast } = useToast();
  const [reindexing, setReindexing] = useState(false);

  const rows = useMemo(() => {
    if (!doc) return [];
    const list: { label: string; value: React.ReactNode }[] = [
      { label: "Status", value: <StatusBadge status={doc.requires_password ? "failed" : doc.status} label={doc.requires_password ? "Password locked" : undefined} /> },
      { label: "Original file", value: <span className="break-all">{doc.original_name}</span> },
      { label: "Pages", value: doc.page_count ? formatNumber(doc.page_count) : "Pending" },
      { label: "Searchable chunks", value: formatNumber(doc.chunk_count) },
      { label: "File size", value: formatBytes(doc.size_bytes) },
      { label: "Collection", value: doc.collection_name || "None" },
      {
        label: "Tags",
        value: doc.tags.length ? (
          <span className="flex flex-wrap justify-end gap-1">
            {doc.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-medium text-muted">
                #{tag}
              </span>
            ))}
          </span>
        ) : (
          "None"
        ),
      },
      { label: "OCR", value: doc.is_scanned ? `Scanned PDF · ${pluralize(doc.ocr_pages, "page")} OCR'd` : "Not needed" },
      {
        label: "Embedding model",
        value: doc.embedding_model ? <span className="font-mono text-[12px]">{doc.embedding_model}</span> : "Pending",
      },
      { label: "Uploaded", value: formatDateTime(doc.created_at) },
      { label: "Last updated", value: formatDateTime(doc.updated_at) },
    ];
    return list;
  }, [doc]);

  if (!doc) {
    return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  }

  const handleReindex = async () => {
    setReindexing(true);
    try {
      const res = await api.documents.reindex(doc.id);
      toast.success("Re-indexing started", doc.title);
      onChanged?.(res.document);
      onClose();
    } catch (err) {
      toast.error("Couldn't re-index PDF", errorMessage(err));
    } finally {
      setReindexing(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Document details"
      description={doc.title}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="outline"
            leftIcon={<Download className="size-4" />}
            onClick={() => {
              const link = document.createElement("a");
              link.href = api.documents.fileUrl(doc.id, true);
              link.rel = "noopener";
              document.body.appendChild(link);
              link.click();
              link.remove();
            }}
          >
            Download PDF
          </Button>
          <Button
            leftIcon={<RefreshCw className="size-4" />}
            loading={reindexing}
            disabled={doc.requires_password || ["queued", "parsing", "ocr", "indexing"].includes(doc.status)}
            onClick={() => void handleReindex()}
          >
            Re-index
          </Button>
        </>
      }
    >
      <div className="overflow-hidden rounded-[16px] border border-separator">
        <dl className="divide-y divide-separator">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[128px_1fr] items-center gap-3 px-4 py-2.5 sm:grid-cols-[160px_1fr]">
              <dt className="text-[12.5px] font-medium text-muted">{row.label}</dt>
              <dd className="min-w-0 text-right text-[13px] font-medium text-primary sm:text-left">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {doc.error_message ? (
        <div className="mt-3 rounded-[14px] bg-danger-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-danger">
          {doc.error_message}
        </div>
      ) : null}
      <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-secondary px-3.5 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        <p className="text-[12px] leading-relaxed text-muted">
          Your PDF is stored privately to your account. Chunks are embedded and searched only inside conversations you
          start.
        </p>
      </div>
    </Sheet>
  );
}

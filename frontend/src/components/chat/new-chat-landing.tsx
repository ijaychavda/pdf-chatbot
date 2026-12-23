"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  ChevronLeft,
  CircleAlert,
  GitCompareArrows,
  Library,
  Loader2,
  Paperclip,
  Quote,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type { CollectionOut, DocumentOut } from "@/lib/types";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { BrandLockup } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { UploadDropzone } from "@/components/pdf/upload-dropzone";
import { Composer } from "@/components/chat/composer";
import { SourceChipBar } from "@/components/chat/source-chip-bar";
import { ScopePickerSheet, type ScopeSelection } from "@/components/chat/document-picker-sheet";

const COMPARE_PROMPT = "Compare the main findings, agreements, and differences across these PDFs.";

const PROMPT_IDEAS = [
  {
    icon: AlignLeft,
    title: "Summarize key points",
    text: "Summarize the key points across these PDFs with page citations.",
    tint: "bg-accent-soft text-accent",
  },
  {
    icon: GitCompareArrows,
    title: "Compare documents",
    text: COMPARE_PROMPT,
    tint: "bg-indigo-soft text-indigo",
  },
  {
    icon: ShieldAlert,
    title: "Spot risks & obligations",
    text: "What are the key risks, obligations, or deadlines mentioned in these documents?",
    tint: "bg-warning-soft text-warning",
  },
  {
    icon: SearchCheck,
    title: "Find specific figures",
    text: "List the key figures, metrics, or dates in these PDFs and where they appear.",
    tint: "bg-success-soft text-success",
  },
] as const;

const QUICK_PILLS = [
  { label: "Summarize", prompt: "Summarize the key points across these PDFs with page citations." },
  { label: "Compare", prompt: COMPARE_PROMPT },
  { label: "Cite exact quotes", prompt: "Give me exact quotes from these PDFs that capture the most important points." },
  { label: "Key figures", prompt: "List the key figures, metrics, or dates in these PDFs and where they appear." },
] as const;

interface LandingParams {
  docs: string | null;
  collection: string | null;
  scope: string | null;
  prompt: string | null;
  mode: string | null;
}

const ALL_SCOPE: ScopeSelection = { scope_mode: "all", collection_id: null, document_ids: [] };

function deriveSelection(params: LandingParams, readyDocs: DocumentOut[], cols: CollectionOut[]): ScopeSelection {
  if (params.docs) {
    const wanted = params.docs
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    const valid = Array.from(new Set(wanted)).filter((id) => readyDocs.some((doc) => doc.id === id));
    if (valid.length > 0) return { scope_mode: "selected", collection_id: null, document_ids: valid };
  }
  if (params.collection) {
    const col = cols.find((item) => item.id === params.collection);
    if (col) return { scope_mode: "collection", collection_id: col.id, document_ids: [] };
  }
  return { ...ALL_SCOPE };
}

function reconcileSelection(prev: ScopeSelection, readyDocs: DocumentOut[], cols: CollectionOut[]): ScopeSelection {
  if (prev.scope_mode === "all") return prev;
  if (prev.scope_mode === "collection") {
    if (prev.collection_id && cols.some((col) => col.id === prev.collection_id)) return prev;
    return { ...ALL_SCOPE };
  }
  const readyIds = new Set(readyDocs.map((doc) => doc.id));
  const kept = prev.document_ids.filter((id) => readyIds.has(id));
  if (kept.length === 0) return { ...ALL_SCOPE };
  if (kept.length === prev.document_ids.length) return prev;
  return { ...prev, document_ids: kept };
}

export function NewChatLanding() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dataVersion, bumpDataVersion, uploadFiles } = useUpload();

  const paramsRef = useRef<LandingParams | null>(null);
  if (paramsRef.current === null) {
    paramsRef.current = {
      docs: searchParams.get("docs"),
      collection: searchParams.get("collection"),
      scope: searchParams.get("scope"),
      prompt: searchParams.get("prompt"),
      mode: searchParams.get("mode"),
    };
  }

  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selection, setSelection] = useState<ScopeSelection>({ ...ALL_SCOPE });
  const initializedRef = useRef(false);

  const [input, setInput] = useState("");
  const [focusSignal, setFocusSignal] = useState(0);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [scopeSheetOpen, setScopeSheetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (initial: boolean) => {
    if (initial) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const [docsRes, colsRes] = await Promise.all([
        api.documents.list({ status: "ready", sort: "newest", limit: 200 }),
        api.collections.list(),
      ]);
      const readyDocs = docsRes.items;
      const cols = colsRes.items;
      setDocs(readyDocs);
      setCollections(cols);
      setLoadError(null);

      if (!initializedRef.current) {
        initializedRef.current = true;
        const params = paramsRef.current ?? { docs: null, collection: null, scope: null, prompt: null, mode: null };
        setSelection(deriveSelection(params, readyDocs, cols));
        const initialPrompt = params.prompt || (params.mode === "compare" ? COMPARE_PROMPT : "");
        if (initialPrompt) {
          setInput(initialPrompt.slice(0, 8000));
          setFocusSignal((value) => value + 1);
        }
      } else {
        setSelection((prev) => reconcileSelection(prev, readyDocs, cols));
      }
    } catch (err) {
      if (initial) setLoadError(errorMessage(err));
    } finally {
      if (initial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The initial load reads URL params once; later bumps (e.g. uploads finishing) only refresh sources.
    const initial = !initializedRef.current;
    void load(initial);
  }, [load, dataVersion]);

  const activeCollection = useMemo(
    () => (selection.scope_mode === "collection" ? collections.find((col) => col.id === selection.collection_id) ?? null : null),
    [collections, selection],
  );

  const selectedDocs = useMemo(() => {
    if (selection.scope_mode === "selected") {
      const set = new Set(selection.document_ids);
      return docs.filter((doc) => set.has(doc.id));
    }
    return [];
  }, [docs, selection]);

  const scopedDocs = useMemo(() => {
    if (selection.scope_mode === "all") return docs;
    if (selection.scope_mode === "collection") {
      if (!activeCollection) return [];
      return docs.filter((doc) => doc.collection_id === activeCollection.id);
    }
    return selectedDocs;
  }, [activeCollection, docs, selectedDocs, selection.scope_mode]);

  const hasAnyReady = docs.length > 0;
  const hasScopedReady = scopedDocs.length > 0;
  const canChat = initializedRef.current && hasScopedReady && !creating;

  const applySelection = useCallback((next: ScopeSelection) => {
    setSelection({
      scope_mode: next.scope_mode,
      collection_id: next.scope_mode === "collection" ? next.collection_id : null,
      document_ids: next.scope_mode === "selected" ? Array.from(new Set(next.document_ids)) : [],
    });
    setCreateError(null);
  }, []);

  const usePrompt = useCallback((text: string) => {
    setInput(text);
    setFocusSignal((value) => value + 1);
  }, []);

  const handleSubmit = useCallback(async () => {
    const content = input.trim();
    if (!content || creating || !hasScopedReady) return;
    setCreating(true);
    setCreateError(null);
    try {
      const detail = await api.conversations.create({
        scope_mode: selection.scope_mode,
        collection_id: selection.scope_mode === "collection" ? selection.collection_id : null,
        document_ids: selection.scope_mode === "selected" ? selection.document_ids : [],
      });
      const id = detail.conversation.id;
      try {
        window.sessionStorage.setItem(`pdfchat:pending:${id}`, JSON.stringify({ content }));
      } catch {
        // If session storage is unavailable the conversation still opens; the user can resend.
      }
      bumpDataVersion();
      router.push(`/chat/${id}`);
    } catch (err) {
      setCreateError(errorMessage(err));
      setCreating(false);
    }
  }, [bumpDataVersion, creating, hasScopedReady, input, router, selection]);

  const handleAttach = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      await uploadFiles(files);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [uploadFiles],
  );

  const heading =
    selection.scope_mode === "collection" && activeCollection
      ? `Chat with ${activeCollection.name}`
      : selection.scope_mode === "selected" && scopedDocs.length === 1
        ? `Chat with ${scopedDocs[0].title}`
        : selection.scope_mode === "selected" && scopedDocs.length > 1
          ? "Compare and explore your PDFs"
          : "Ask anything across your PDFs";

  return (
    <div className="flex h-[calc(100dvh-70px-env(safe-area-inset-bottom))] flex-col overflow-hidden bg-canvas lg:h-dvh">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-separator bg-[var(--bg-glass)] px-3 backdrop-blur-2xl backdrop-saturate-150 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            title="Back to dashboard"
            className="press grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary lg:hidden"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <Link href="/dashboard" className="press min-w-0 rounded-[10px]" aria-label="PDFChat dashboard">
            <BrandLockup subtitle="New chat" />
          </Link>
        </div>
        <HeaderActions />
      </header>

      {/* Scope bar */}
      {!loading && !loadError ? (
        <SourceChipBar
          scopeMode={selection.scope_mode}
          documents={scopedDocs}
          collection={activeCollection}
          onEdit={() => setScopeSheetOpen(true)}
          editLabel="Change sources"
          className="shrink-0"
        />
      ) : null}

      {/* Main */}
      {loading && !initializedRef.current ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="size-6 animate-spin text-accent" />
          <p className="text-[13px] font-medium">Loading your library…</p>
        </div>
      ) : loadError && !initializedRef.current ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <span className="mb-4 grid size-14 place-items-center rounded-[18px] bg-danger-soft text-danger">
            <CircleAlert className="size-6" />
          </span>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-primary">We couldn&apos;t load your sources</h2>
          <p className="mt-1.5 max-w-[360px] text-[13.5px] leading-relaxed text-muted">{loadError}</p>
          <Button className="mt-5" onClick={() => void load(true)} loading={loading}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-[840px] flex-col px-4 pb-6 pt-7 sm:px-6 sm:pt-12">
              <div className="flex flex-col items-center text-center">
                <span className="relative grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-accent to-indigo text-white shadow-[0_10px_30px_var(--accent-ring)]">
                  <Sparkles className="size-7" strokeWidth={2.1} />
                  <span className="absolute -right-1 -top-1 size-3.5 rounded-full border-2 border-canvas bg-warning" aria-hidden />
                </span>
                <h1 className="mt-5 max-w-[600px] text-balance text-[26px] font-bold leading-tight tracking-[-0.025em] text-primary sm:text-[32px]">
                  {hasAnyReady ? heading : "Start chatting with your PDFs"}
                </h1>
                <p className="mt-2.5 max-w-[500px] text-[14px] leading-relaxed text-muted sm:text-[15px]">
                  {hasAnyReady
                    ? "Ask a question, compare documents, or pull exact quotes. Every answer is grounded in the sources below with page-level citations you can open in the PDF viewer."
                    : "Upload one or more PDFs — once they finish indexing you can ask anything across all of them and jump straight to the cited pages."}
                </p>
              </div>

              {!hasAnyReady ? (
                <div className="mx-auto mt-7 w-full max-w-[640px]">
                  <UploadDropzone variant="hero" />
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[13px] text-muted">
                    <span>Already uploaded something?</span>
                    <Link
                      href="/library"
                      className="press inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent hover:text-on-accent"
                    >
                      <Library className="size-3.5" />
                      Open your library
                    </Link>
                  </div>
                  <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
                    {[
                      { step: "1", title: "Upload PDFs", body: "Drop multiple files at once — up to 50 MB each." },
                      { step: "2", title: "We index them", body: "Text is extracted, OCR'd if scanned, and embedded." },
                      { step: "3", title: "Ask anything", body: "Get grounded answers with citations to each page." },
                    ].map((item) => (
                      <div
                        key={item.step}
                        className="rounded-[16px] bg-surface p-3.5 text-left shadow-card dark:border dark:border-white/[0.06]"
                      >
                        <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">
                          {item.step}
                        </span>
                        <p className="mt-2 text-[13.5px] font-semibold text-primary">{item.title}</p>
                        <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{item.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {hasAnyReady && !hasScopedReady ? (
                    <div className="mx-auto mt-6 flex w-full max-w-[640px] flex-col gap-2.5 rounded-[16px] border border-warning/30 bg-warning-soft/60 px-4 py-3.5 sm:flex-row sm:items-center">
                      <TriangleAlert className="size-[18px] shrink-0 text-warning" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold leading-snug text-primary">
                          No ready PDFs in this scope yet
                        </p>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                          {selection.scope_mode === "collection"
                            ? "This collection has no finished PDFs yet. Pick another scope or wait for indexing to finish."
                            : "The selected PDFs aren't ready to chat yet. Pick other sources or search your whole library."}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setScopeSheetOpen(true)}>
                          Change sources
                        </Button>
                        <Button size="sm" variant="tinted" onClick={() => applySelection({ ...ALL_SCOPE })}>
                          Use all PDFs
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {hasScopedReady ? (
                    <div className="mx-auto mt-8 grid w-full max-w-[660px] gap-2.5 sm:grid-cols-2">
                      {PROMPT_IDEAS.map((idea) => {
                        const Icon = idea.icon;
                        return (
                          <button
                            key={idea.title}
                            type="button"
                            onClick={() => usePrompt(idea.text)}
                            className="press group flex items-start gap-3 rounded-[16px] border border-separator bg-surface p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card"
                          >
                            <span className={cn("grid size-9 shrink-0 place-items-center rounded-[11px]", idea.tint)}>
                              <Icon className="size-[18px]" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[13.5px] font-semibold text-primary">{idea.title}</span>
                              <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-muted">
                                {idea.text}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Quote className="size-3.5 text-accent" />
                      Inline <span className="font-semibold text-primary">[1]</span> citations
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Library className="size-3.5 text-accent" />
                      {pluralize(scopedDocs.length, "PDF")} in scope
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="size-3.5 text-accent" />
                      Jump to the highlighted page
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Composer dock */}
          {hasAnyReady ? (
            <div className="shrink-0 border-t border-separator bg-surface/90 px-3 pb-2.5 pt-2.5 backdrop-blur-xl sm:px-5">
              <div className="mx-auto w-full max-w-[840px]">
                {createError ? (
                  <div
                    role="alert"
                    className="mb-2.5 flex items-start gap-2.5 rounded-[14px] border border-danger/25 bg-danger-soft px-3.5 py-2.5"
                  >
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-snug text-primary">Couldn&apos;t start the chat</p>
                      <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{createError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateError(null)}
                      className="press rounded-full px-2 py-0.5 text-[12px] font-semibold text-muted hover:bg-fill hover:text-primary"
                    >
                      Dismiss
                    </button>
                  </div>
                ) : null}

                <div className="suggested-chip-scroll mb-2 flex items-center gap-1.5 overflow-x-auto px-0.5 pb-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    className="hidden"
                    onChange={(event) => void handleAttach(event.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={creating}
                    title="Upload a PDF to your library"
                    className="press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-separator-strong px-2.5 text-[12px] font-semibold text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                  >
                    {creating ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />}
                    Attach PDF
                  </button>
                  <span className="mx-0.5 h-4 w-px shrink-0 bg-separator" aria-hidden />
                  {QUICK_PILLS.map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => usePrompt(pill.prompt)}
                      disabled={creating || !hasScopedReady}
                      title={pill.prompt}
                      className="press inline-flex h-7 shrink-0 items-center rounded-full bg-fill px-2.5 text-[12px] font-semibold text-muted transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <Composer
                  value={input}
                  onChange={(value) => {
                    setInput(value);
                    if (createError) setCreateError(null);
                  }}
                  onSubmit={() => void handleSubmit()}
                  disabled={!canChat}
                  placeholder={
                    !hasScopedReady
                      ? "Choose at least one ready PDF to start asking…"
                      : creating
                        ? "Starting your chat…"
                        : "Ask anything about your PDFs…"
                  }
                  autoFocus
                  focusSignal={focusSignal}
                  footerHint={
                    <span className="truncate">
                      {creating ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-accent">
                          <Loader2 className="size-3 animate-spin" />
                          Opening your new chat…
                        </span>
                      ) : (
                        "Answers are grounded in your sources with page citations"
                      )}
                    </span>
                  }
                />
              </div>
            </div>
          ) : null}
        </>
      )}

      <ScopePickerSheet
        open={scopeSheetOpen}
        onClose={() => setScopeSheetOpen(false)}
        initial={selection}
        onApply={applySelection}
        title="Choose chat sources"
        description="Pick which PDFs the assistant can search. You can change this later inside the chat."
        applyLabel="Use these sources"
      />
    </div>
  );
}

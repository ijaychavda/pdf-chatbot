"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlignLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  FileText,
  FolderPlus,
  GitCompareArrows,
  HardDrive,
  Layers,
  MessageSquarePlus,
  MessageSquareText,
  Pin,
  Plus,
  SearchCheck,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  cn,
  errorMessage,
  firstName,
  formatBytes,
  formatLongDate,
  formatNumber,
  formatRelative,
  greetingFor,
  pluralize,
  stripMarkdown,
} from "@/lib/format";
import type { DashboardSummary, DocumentOut } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { UploadDropzone } from "@/components/pdf/upload-dropzone";
import { PdfCard } from "@/components/pdf/pdf-card";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { DocumentPreviewSheet } from "@/components/documents/document-preview-sheet";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, SectionHeader, Skeleton, SkeletonCard } from "@/components/ui/feedback";

const PROMPT_IDEAS = [
  {
    icon: AlignLeft,
    title: "Summarize key points",
    text: "Summarize the key points across these documents with page citations.",
    tint: "bg-accent-soft text-accent",
  },
  {
    icon: GitCompareArrows,
    title: "Compare documents",
    text: "Compare the main findings, agreements, and differences across these PDFs.",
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
];

function KpiCard({
  icon,
  tint,
  label,
  value,
  sub,
  href,
  progress,
}: {
  icon: React.ReactNode;
  tint: string;
  label: string;
  value: string;
  sub: string;
  href: string;
  progress?: { value: number; tone?: "accent" | "success" | "danger" | "warning" };
}) {
  return (
    <Link
      href={href}
      className="press group relative flex flex-col overflow-hidden rounded-[20px] bg-surface p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float dark:border dark:border-white/[0.06] sm:p-[var(--card-pad)]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-semibold leading-snug text-muted">{label}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] [&>svg]:size-4", tint)}>{icon}</span>
      </div>
      <p className="mt-2 text-[28px] font-bold leading-none tracking-[-0.03em] text-primary tabular">{value}</p>
      <p className="mt-2 truncate text-[12px] leading-snug text-muted" title={sub}>
        {sub}
      </p>
      {progress ? (
        <ProgressBar
          value={progress.value}
          tone={progress.tone}
          className="mt-2.5 h-1.5"
        />
      ) : null}
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-9 w-72 max-w-[70vw]" />
          <Skeleton className="mt-2.5 h-4 w-56" />
        </div>
        <Skeleton className="hidden h-10 w-40 rounded-full lg:block" />
      </div>
      <Skeleton className="mt-6 h-[112px] w-full rounded-[20px]" />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-4 h-8 w-16" />
            <Skeleton className="mt-3 h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="mt-8">
        <Skeleton className="mb-3 h-6 w-40" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { dataVersion } = useUpload();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.dashboard.summary();
      setSummary(data);
      setError(null);
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const hasProcessing = (summary?.processing_documents.length ?? 0) > 0;
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = window.setInterval(() => void load(true), 1800);
    return () => window.clearInterval(timer);
  }, [hasProcessing, load]);

  const kpis = summary?.kpis;
  const onboarding = summary?.onboarding;
  const storagePct = useMemo(() => {
    if (!kpis || !kpis.storage_quota_bytes) return 0;
    return Math.min(100, Math.round((kpis.storage_used_bytes / kpis.storage_quota_bytes) * 100));
  }, [kpis]);

  const recentDocs = (summary?.recent_documents ?? []).slice(0, 8);
  const recentChats = (summary?.recent_conversations ?? []).slice(0, 5);
  const collections = summary?.collections ?? [];

  if (loading && !summary) return <DashboardSkeleton />;

  if (error && !summary) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load your dashboard"
          description={error}
          action={
            <Button onClick={() => void load()} loading={loading}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!summary || !kpis || !onboarding) return <DashboardSkeleton />;

  const ready = onboarding.has_ready_documents;
  const name = firstName(user?.full_name || "");

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">
            {greetingFor()}, {name}
          </h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            {formatLongDate()}
            <span className="mx-1.5 text-faint">·</span>
            {kpis.documents_ready > 0
              ? `${pluralize(kpis.documents_ready, "PDF")} ready to chat`
              : "Let's get your first PDFs ready to chat"}
          </p>
        </div>
        <HeaderActions className="hidden lg:flex" />
      </header>

      {/* Hero upload */}
      <section className="mt-5 sm:mt-6" aria-label="Upload PDFs">
        <UploadDropzone variant="hero" />
      </section>

      {/* KPI grid */}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Workspace summary">
        <KpiCard
          icon={<FileText />}
          tint="bg-accent-soft text-accent"
          label="Documents"
          value={formatNumber(kpis.documents_total)}
          sub={
            kpis.documents_total === 0
              ? "Upload your first PDF"
              : [
                  `${formatNumber(kpis.documents_ready)} ready`,
                  kpis.documents_processing > 0 ? `${kpis.documents_processing} processing` : null,
                  kpis.documents_failed > 0 ? `${kpis.documents_failed} need attention` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
          href="/library"
        />
        <KpiCard
          icon={<Layers />}
          tint="bg-indigo-soft text-indigo"
          label="Pages Indexed"
          value={formatNumber(kpis.pages_indexed)}
          sub={
            kpis.chunks_total > 0
              ? `${formatNumber(kpis.chunks_total)} searchable chunks`
              : "Searchable across every answer"
          }
          href="/library"
        />
        <KpiCard
          icon={<MessageSquareText />}
          tint="bg-success-soft text-success"
          label="Conversations"
          value={formatNumber(kpis.conversations_total)}
          sub={
            kpis.conversations_total === 0
              ? "Ask your first question"
              : `${pluralize(kpis.saved_total, "saved answer")} in your notebook`
          }
          href="/history"
        />
        <KpiCard
          icon={<HardDrive />}
          tint="bg-warning-soft text-warning"
          label="Storage Used"
          value={`${storagePct}%`}
          sub={`${formatBytes(kpis.storage_used_bytes)} of ${formatBytes(kpis.storage_quota_bytes)}`}
          href="/settings"
          progress={{ value: storagePct, tone: storagePct >= 90 ? "danger" : storagePct >= 75 ? "warning" : "accent" }}
        />
      </section>

      {/* Onboarding for brand-new workspaces */}
      {!onboarding.has_documents ? (
        <section className="mt-7" aria-label="Getting started">
          <div className="rounded-[22px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-accent-soft text-accent">
                <Sparkles className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-semibold tracking-[-0.012em] text-primary">
                  Get started in three steps
                </h2>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-muted">
                  Upload your PDFs, organize them into collections, then ask anything. Every answer comes with
                  page-level citations you can open in the built-in viewer.
                </p>
              </div>
            </div>
            <ol className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                {
                  step: 1,
                  title: "Upload PDFs",
                  body: "Drag multiple PDFs into the upload bar above — up to 50 MB each. Scanned files get OCR'd automatically.",
                  done: onboarding.has_documents,
                },
                {
                  step: 2,
                  title: "Organize into collections",
                  body: "Group contracts, papers, or handbooks into collections you can chat with in one click.",
                  done: onboarding.has_collections,
                  action: !onboarding.has_collections ? (
                    <button
                      type="button"
                      onClick={() => setCollectionOpen(true)}
                      className="press inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[12.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent"
                    >
                      <Plus className="size-3.5" />
                      New collection
                    </button>
                  ) : null,
                },
                {
                  step: 3,
                  title: "Ask anything",
                  body: "Compare documents, summarize key points, or pull exact quotes — with [1] citations on every claim.",
                  done: onboarding.has_conversations,
                },
              ].map((item) => (
                <li
                  key={item.step}
                  className="flex flex-col rounded-[18px] bg-secondary/70 p-4 dark:bg-white/[0.04]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-bold",
                        item.done ? "bg-success text-white" : "bg-accent-soft text-accent",
                      )}
                    >
                      {item.done ? <Check className="size-4" strokeWidth={3} /> : item.step}
                    </span>
                    <p className="text-[14px] font-semibold text-primary">{item.title}</p>
                  </div>
                  <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted">{item.body}</p>
                  {item.action ? <div className="mt-3">{item.action}</div> : null}
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {/* Recent documents */}
      {recentDocs.length > 0 || kpis.documents_processing > 0 ? (
        <section className="mt-8" aria-label="Recent documents">
          <SectionHeader
            title="Recent Documents"
            subtitle={
              hasProcessing
                ? "Indexing in progress — status updates live"
                : `${formatNumber(kpis.documents_total)} in your library`
            }
            action={
              <Link
                href="/library"
                className="press inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent-soft"
              >
                See all
                <ChevronRight className="size-4" />
              </Link>
            }
          />
          {recentDocs.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {recentDocs.map((doc: DocumentOut) => (
                <PdfCard key={doc.id} doc={doc} onOpen={() => setPreviewDocId(doc.id)} />
              ))}
            </div>
          ) : (
            <div className="rounded-[20px] bg-surface px-5 py-6 text-center text-[13.5px] text-muted shadow-card dark:border dark:border-white/[0.06]">
              New PDFs will appear here as soon as they finish uploading.
            </div>
          )}
        </section>
      ) : null}

      {/* Recent chats + collections */}
      <div className="mt-8 grid items-start gap-5 lg:grid-cols-5">
        <section className="lg:col-span-3" aria-label="Recent chats">
          <SectionHeader
            title="Recent Chats"
            action={
              <Link
                href="/history"
                className="press inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent-soft"
              >
                See all
                <ChevronRight className="size-4" />
              </Link>
            }
          />
          <div className="overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            {recentChats.length === 0 ? (
              <EmptyState
                compact
                icon={<MessageSquareText />}
                title="No conversations yet"
                description={
                  ready
                    ? "Start a chat across your PDFs — answers include citations you can open in the viewer."
                    : "Upload a PDF first, then ask anything about it."
                }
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
            ) : (
              <div className="divide-y divide-separator">
                {recentChats.map((chat) => (
                  <Link
                    key={chat.id}
                    href={`/chat/${chat.id}`}
                    className="group flex items-center gap-3 px-4 py-[var(--row-py)] transition-colors hover:bg-fill/60"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent-soft text-accent">
                      <MessageSquareText className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[14px] font-semibold text-primary">{chat.title}</p>
                        {chat.is_pinned ? <Pin className="size-3 shrink-0 text-accent" /> : null}
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-muted">
                        {chat.last_message_preview
                          ? stripMarkdown(chat.last_message_preview)
                          : `${pluralize(chat.doc_count, "PDF")} in scope`}
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      <Badge tone="gray">{pluralize(chat.doc_count, "PDF")}</Badge>
                      <span className="w-[62px] text-right text-[12px] text-faint tabular">
                        {formatRelative(chat.last_msg_at || chat.created_at)}
                      </span>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-2" aria-label="Collections">
          <SectionHeader
            title="Collections"
            action={
              <button
                type="button"
                onClick={() => setCollectionOpen(true)}
                className="press inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent-soft"
              >
                <Plus className="size-4" />
                New
              </button>
            }
          />
          <div className="overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            {collections.length === 0 ? (
              <EmptyState
                compact
                icon={<FolderPlus />}
                title="No collections yet"
                description="Create folders like Research, Contracts, or Exams to chat with related PDFs together."
                action={
                  <Button variant="tinted" size="sm" leftIcon={<Plus className="size-4" />} onClick={() => setCollectionOpen(true)}>
                    New collection
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-separator">
                {collections.map((collection) => (
                  <div
                    key={collection.id}
                    className="flex items-center gap-2.5 px-4 py-[var(--row-py)] transition-colors hover:bg-fill/40"
                  >
                    <Link href={`/collections/${collection.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <CollectionGlyph color={collection.color} icon={collection.icon} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-primary">{collection.name}</p>
                        <p className="mt-0.5 truncate text-[12px] text-muted tabular">
                          {pluralize(collection.document_count, "PDF")} · {pluralize(collection.page_count, "page")}
                        </p>
                      </div>
                    </Link>
                    <Link
                      href={`/chat?collection=${collection.id}`}
                      title={`Chat with ${collection.name}`}
                      className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent"
                    >
                      <MessageSquareText className="size-3.5" />
                      <span className="hidden sm:inline">Chat</span>
                    </Link>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setCollectionOpen(true)}
                  className="press flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-semibold text-accent transition-colors hover:bg-accent-soft/50"
                >
                  <Plus className="size-4" />
                  New collection
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Setup checklist when partially complete */}
      {onboarding.has_documents && (!onboarding.has_collections || !onboarding.has_conversations) ? (
        <section className="mt-8" aria-label="Finish setup">
          <div className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-primary">Finish setting up your workspace</h2>
                <p className="mt-0.5 text-[13px] text-muted">A couple of quick steps to get the most out of PDFChat.</p>
              </div>
            </div>
            <div className="mt-3.5 grid gap-2 sm:grid-cols-3">
              {[
                { label: "Upload a ready PDF", done: onboarding.has_ready_documents, hint: onboarding.has_ready_documents ? "Done" : "Still indexing…" },
                { label: "Create a collection", done: onboarding.has_collections, hint: onboarding.has_collections ? "Done" : "Group related PDFs" },
                { label: "Start a conversation", done: onboarding.has_conversations, hint: onboarding.has_conversations ? "Done" : "Ask your first question" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-[14px] bg-secondary/70 px-3 py-2.5 dark:bg-white/[0.04]"
                >
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full",
                      item.done ? "bg-success text-white" : "border-[1.5px] border-separator-strong text-transparent",
                    )}
                  >
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <div className="min-w-0">
                    <p className={cn("truncate text-[13px] font-semibold", item.done ? "text-muted line-through" : "text-primary")}>
                      {item.label}
                    </p>
                    <p className="truncate text-[11.5px] text-faint">{item.hint}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Suggested prompts */}
      {ready ? (
        <section className="mt-8" aria-label="Suggested prompts">
          <SectionHeader
            title="Try asking across your library"
            subtitle="One click starts a new chat scoped to all ready PDFs"
          />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {PROMPT_IDEAS.map((idea) => {
              const Icon = idea.icon;
              return (
                <Link
                  key={idea.title}
                  href={`/chat?scope=all&prompt=${encodeURIComponent(idea.text)}`}
                  className="press group flex flex-col rounded-[18px] bg-surface p-4 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float dark:border dark:border-white/[0.06]"
                >
                  <span className={cn("grid size-9 place-items-center rounded-[11px]", idea.tint)}>
                    <Icon className="size-[18px]" />
                  </span>
                  <p className="mt-3 text-[14px] font-semibold text-primary">{idea.title}</p>
                  <p className="mt-1 line-clamp-2 flex-1 text-[12.5px] leading-relaxed text-muted">{idea.text}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent">
                    Ask this
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      <CollectionDialog open={collectionOpen} onClose={() => setCollectionOpen(false)} onSaved={() => void load(true)} />
      <DocumentPreviewSheet
        documentId={previewDocId}
        open={Boolean(previewDocId)}
        onClose={() => setPreviewDocId(null)}
        onChanged={() => void load(true)}
      />
    </div>
  );
}

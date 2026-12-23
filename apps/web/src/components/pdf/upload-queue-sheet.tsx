"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  MessageSquareText,
  RefreshCw,
  TriangleAlert,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useUpload, type UploadQueueItem } from "@/components/providers/upload-provider";
import { Badge, ProgressBar, StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { cn, formatBytes, pluralize } from "@/lib/format";

function isActive(item: UploadQueueItem): boolean {
  return item.status === "uploading" || ["queued", "parsing", "ocr", "indexing"].includes(item.status);
}

function UploadRow({ item }: { item: UploadQueueItem }) {
  const { cancelItem, retryItem, removeItem, unlockItem } = useUpload();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const active = isActive(item);
  const processing = ["queued", "parsing", "ocr", "indexing"].includes(item.status);
  const progressTone =
    item.status === "failed" ? "danger" : item.status === "ocr" ? "warning" : item.status === "ready" ? "success" : "accent";

  const submitPassword = async () => {
    if (!password.trim() || item.unlocking) return;
    const ok = await unlockItem(item.id, password);
    if (ok) setPassword("");
  };

  return (
    <div className="rounded-[16px] bg-secondary/70 p-3 dark:bg-white/[0.04]">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-[11px]",
            item.status === "failed"
              ? "bg-danger-soft text-danger"
              : item.status === "ready"
                ? "bg-success-soft text-success"
                : "bg-accent-soft text-accent",
          )}
        >
          {item.status === "uploading" || processing ? (
            <Loader2 className="size-[18px] animate-spin" />
          ) : item.status === "ready" ? (
            <CheckCircle2 className="size-[18px]" />
          ) : item.status === "failed" ? (
            <TriangleAlert className="size-[18px]" />
          ) : (
            <FileText className="size-[18px]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-[13.5px] font-semibold leading-snug text-primary" title={item.filename}>
              {item.document?.title || item.filename}
            </p>
            <div className="flex shrink-0 items-center gap-0.5">
              {item.status === "failed" && !item.requiresPassword && (item.file || item.document) ? (
                <button
                  type="button"
                  aria-label={`Retry ${item.filename}`}
                  title="Retry"
                  onClick={() => void retryItem(item.id)}
                  className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary"
                >
                  <RefreshCw className="size-3.5" />
                </button>
              ) : null}
              {item.status === "ready" && item.document ? (
                <button
                  type="button"
                  aria-label={`Chat with ${item.filename}`}
                  title="Chat with this PDF"
                  onClick={() => router.push(`/chat?docs=${item.document!.id}`)}
                  className="press grid size-7 place-items-center rounded-full text-accent transition-colors hover:bg-accent-soft"
                >
                  <MessageSquareText className="size-3.5" />
                </button>
              ) : null}
              {item.status === "duplicate" && item.document ? (
                <button
                  type="button"
                  aria-label={`Open ${item.filename}`}
                  title="Open in library"
                  onClick={() => {
                    router.push(`/library?doc=${item.document!.id}`);
                  }}
                  className="press grid size-7 place-items-center rounded-full text-accent transition-colors hover:bg-accent-soft"
                >
                  <FolderOpen className="size-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                aria-label={item.status === "uploading" ? `Cancel upload of ${item.filename}` : `Remove ${item.filename} from queue`}
                title={item.status === "uploading" ? "Cancel upload" : "Remove from queue"}
                onClick={() => (item.status === "uploading" ? cancelItem(item.id) : removeItem(item.id))}
                className="press grid size-7 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            <span className="tabular">{formatBytes(item.size)}</span>
            {item.status === "uploading" ? (
              <>
                <span className="text-faint">·</span>
                <span>Uploading… {item.progress}%</span>
              </>
            ) : processing ? (
              <>
                <span className="text-faint">·</span>
                <span>
                  {item.stageMessage || "Processing"} · {Math.round(item.progress || 0)}%
                </span>
              </>
            ) : item.status === "duplicate" ? (
              <>
                <span className="text-faint">·</span>
                <Badge tone="gray">Already in library — reusing it</Badge>
              </>
            ) : item.status === "ready" ? (
              <>
                <span className="text-faint">·</span>
                <span>Ready to chat</span>
              </>
            ) : null}
          </div>

          {item.status === "uploading" || processing ? (
            <ProgressBar value={item.progress} tone={progressTone} className="mt-2 h-1.5" />
          ) : null}

          {item.status === "failed" && item.requiresPassword && item.document ? (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-warning">
                <Lock className="size-3.5 shrink-0" />
                <span>This PDF is password-protected. Enter the password to unlock it.</span>
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitPassword();
                }}
              >
                <div className="relative min-w-0 flex-1">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="PDF password"
                    autoComplete="off"
                    className="input-base h-9 rounded-[10px]! py-0! pr-9 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-faint hover:text-primary"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <X className="size-3.5" /> : <Lock className="size-3.5" />}
                  </button>
                </div>
                <Button type="submit" size="sm" loading={item.unlocking} disabled={!password.trim()}>
                  Unlock
                </Button>
              </form>
              {item.passwordError ? <p className="text-[12.5px] text-danger">{item.passwordError}</p> : null}
            </div>
          ) : null}

          {item.status === "failed" && !item.requiresPassword && item.error ? (
            <p className="mt-1.5 text-[12.5px] leading-snug text-danger">{item.error}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function UploadQueueSheet() {
  const { queue, sheetOpen, openSheet, closeSheet, clearCompleted } = useUpload();

  const counts = useMemo(() => {
    const uploading = queue.filter((q) => q.status === "uploading").length;
    const processing = queue.filter((q) => ["queued", "parsing", "ocr", "indexing"].includes(q.status)).length;
    const ready = queue.filter((q) => q.status === "ready").length;
    const failed = queue.filter((q) => q.status === "failed").length;
    const active = queue.filter(isActive);
    const avgProgress = active.length
      ? Math.round(active.reduce((sum, item) => sum + (item.progress || 0), 0) / active.length)
      : 100;
    return { uploading, processing, ready, failed, active: active.length, avgProgress };
  }, [queue]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSheet();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen, closeSheet]);

  const title = counts.uploading > 0
    ? `Uploading ${pluralize(counts.uploading, "PDF")}`
    : counts.processing > 0
      ? `Indexing ${pluralize(counts.processing, "PDF")}`
      : counts.failed > 0
        ? "Uploads need attention"
        : counts.active > 0
          ? "Working on your PDFs"
          : "All uploads finished";

  const hasCompleted = queue.some((q) => ["ready", "duplicate", "canceled"].includes(q.status));

  return (
    <>
      <AnimatePresence>
        {sheetOpen ? (
          <div className="fixed inset-0 z-[95] flex items-end justify-end sm:p-6">
            <motion.div
              className="absolute inset-0 bg-black/30 sm:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeSheet}
              aria-hidden
            />
            <motion.aside
              role="dialog"
              aria-label="Upload queue"
              initial={{ opacity: 0, y: 64, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 48, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
              className="relative z-10 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-pop dark:border dark:border-white/10 sm:max-h-[72dvh] sm:w-[408px] sm:rounded-[24px]"
            >
              <div className="flex justify-center pb-1 pt-2.5 sm:hidden" aria-hidden>
                <span className="h-1.5 w-10 rounded-full bg-fill-strong" />
              </div>
              <div className="flex items-start gap-3 border-b border-separator px-4 pb-3.5 pt-3 sm:px-5 sm:pt-4">
                <div
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-[13px]",
                    counts.failed > 0 && counts.active === 0
                      ? "bg-danger-soft text-danger"
                      : counts.active > 0
                        ? "bg-accent-soft text-accent"
                        : "bg-success-soft text-success",
                  )}
                >
                  {counts.active > 0 ? (
                    <CloudUpload className="size-5" />
                  ) : counts.failed > 0 ? (
                    <TriangleAlert className="size-5" />
                  ) : (
                    <CheckCircle2 className="size-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-primary">{title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                    {counts.active > 0
                      ? "You can keep working while we prepare your PDFs."
                      : counts.failed > 0
                        ? "Retry failed files or enter a password to unlock them."
                        : "Your PDFs are ready in your library."}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Minimize upload queue"
                  onClick={closeSheet}
                  className="press -mr-1 -mt-1 grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
                >
                  <ChevronDown className="size-[18px]" />
                </button>
              </div>

              <div className="thin-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3 sm:px-4">
                {queue.length === 0 ? (
                  <div className="px-4 py-10 text-center text-[13.5px] text-muted">
                    Nothing in the queue. Drop some PDFs to get started.
                  </div>
                ) : (
                  queue.map((item) => <UploadRow key={item.id} item={item} />)
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-separator px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:pb-3">
                <button
                  type="button"
                  onClick={clearCompleted}
                  disabled={!hasCompleted}
                  className="rounded-lg px-2 py-1.5 text-[13px] font-medium text-muted transition-colors hover:text-primary disabled:opacity-40"
                >
                  Clear completed
                </button>
                <Button variant="secondary" size="sm" onClick={closeSheet}>
                  Done
                </Button>
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Minimized indicator when the queue is minimized but work is still in progress */}
      <AnimatePresence>
        {!sheetOpen && queue.length > 0 && (counts.active > 0 || counts.failed > 0) ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            onClick={openSheet}
            className="ios-glass-strong press fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-[90] flex items-center gap-2.5 rounded-full py-2 pl-3 pr-4 shadow-float lg:bottom-6 lg:right-6"
          >
            {counts.active > 0 ? (
              <Loader2 className="size-4 animate-spin text-accent" />
            ) : (
              <TriangleAlert className="size-4 text-danger" />
            )}
            <span className="text-[13px] font-semibold text-primary">
              {counts.active > 0 ? `Indexing ${pluralize(counts.active, "PDF")}` : `${pluralize(counts.failed, "file")} failed`}
            </span>
            {counts.active > 0 ? <StatusBadge status="indexing" label={`${counts.avgProgress}%`} /> : null}
          </motion.button>
        ) : null}
      </AnimatePresence>
    </>
  );
}

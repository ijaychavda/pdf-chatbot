"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError } from "@/lib/api";
import { formatBytes, pluralize } from "@/lib/format";
import type { DocumentOut, DocumentStatus } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";

export type UploadStatus = "uploading" | DocumentStatus | "duplicate" | "canceled";

export interface UploadQueueItem {
  id: string;
  filename: string;
  size: number;
  file: File | null;
  status: UploadStatus;
  progress: number;
  stageMessage: string | null;
  error: string | null;
  errorCode: string | null;
  requiresPassword: boolean;
  passwordError: string | null;
  unlocking: boolean;
  document: DocumentOut | null;
  collectionId: string | null;
  duplicate: boolean;
  createdAt: number;
}

export interface AppNotification {
  id: string;
  tone: "success" | "error" | "warning" | "info";
  title: string;
  message: string;
  filename?: string;
  documentId?: string;
  retryItemId?: string;
  createdAt: number;
  read: boolean;
}

interface UploadContextValue {
  queue: UploadQueueItem[];
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  uploadFiles: (files: File[] | FileList, options?: { collectionId?: string | null }) => Promise<void>;
  cancelItem: (id: string) => void;
  retryItem: (id: string) => Promise<void>;
  removeItem: (id: string) => void;
  clearCompleted: () => void;
  unlockItem: (id: string, password: string) => Promise<boolean>;
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationsRead: () => void;
  clearNotifications: () => void;
  dismissNotification: (id: string) => void;
  retryFromNotification: (id: string) => Promise<void>;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const UploadContext = createContext<UploadContextValue | null>(null);

const PROCESSING: ReadonlySet<string> = new Set(["queued", "parsing", "ocr", "indexing"]);
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const BATCH_SIZE = 10;

let localCounter = 0;
function nextLocalId(prefix = "up"): string {
  localCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${localCounter}`;
}

export function isProcessingStatus(status: string): boolean {
  return PROCESSING.has(status);
}

const SUPPORTED_NAME_RE = /\.(pdf|txt|md|csv|docx|pptx|xlsx)$/i;
const SUPPORTED_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

function validateFile(file: File): { code: string; message: string } | null {
  const allowed = SUPPORTED_NAME_RE.test(file.name || "") || SUPPORTED_MIME_TYPES.has(file.type);
  if (!allowed) {
    return {
      code: "INVALID_TYPE",
      message: "Unsupported file type. Upload PDF, TXT, MD, CSV, DOCX, PPTX, or XLSX.",
    };
  }
  if (file.size === 0) {
    return { code: "EMPTY_FILE", message: "This file is empty." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { code: "FILE_TOO_LARGE", message: `Files must be ${formatBytes(MAX_FILE_BYTES, 0)} or smaller.` };
  }
  return null;
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const queueRef = useRef<UploadQueueItem[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const commitQueue = useCallback((updater: UploadQueueItem[] | ((prev: UploadQueueItem[]) => UploadQueueItem[])) => {
    const next = typeof updater === "function" ? updater(queueRef.current) : updater;
    queueRef.current = next;
    setQueue(next);
  }, []);

  const bumpDataVersion = useCallback(() => setDataVersion((v) => v + 1), []);

  const pushNotification = useCallback(
    (input: Omit<AppNotification, "id" | "createdAt" | "read">) => {
      const item: AppNotification = {
        ...input,
        id: nextLocalId("ntf"),
        createdAt: Date.now(),
        read: false,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 40));
    },
    [],
  );

  const uploadFiles = useCallback(
    async (files: File[] | FileList, options: { collectionId?: string | null } = {}) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      const collectionId = options.collectionId ?? null;
      const now = Date.now();
      const valid: { localId: string; file: File }[] = [];
      const initialItems: UploadQueueItem[] = [];

      for (const file of list) {
        const localId = nextLocalId();
        const invalid = validateFile(file);
        if (invalid) {
          initialItems.push({
            id: localId,
            filename: file.name || "Untitled.pdf",
            size: file.size,
            file: null,
            status: "failed",
            progress: 0,
            stageMessage: null,
            error: invalid.message,
            errorCode: invalid.code,
            requiresPassword: false,
            passwordError: null,
            unlocking: false,
            document: null,
            collectionId,
            duplicate: false,
            createdAt: now,
          });
        } else {
          valid.push({ localId, file });
          initialItems.push({
            id: localId,
            filename: file.name,
            size: file.size,
            file,
            status: "uploading",
            progress: 6,
            stageMessage: "Uploading",
            error: null,
            errorCode: null,
            requiresPassword: false,
            passwordError: null,
            unlocking: false,
            document: null,
            collectionId,
            duplicate: false,
            createdAt: now,
          });
        }
      }

      commitQueue((prev) => [...initialItems, ...prev]);
      setSheetOpen(true);

      for (let start = 0; start < valid.length; start += BATCH_SIZE) {
        const batch = valid.slice(start, start + BATCH_SIZE);
        const controller = new AbortController();
        controllersRef.current.set(batch[0].localId, controller);
        const batchIds = new Set(batch.map((b) => b.localId));
        try {
          const res = await api.documents.upload(
            batch.map((b) => b.file),
            collectionId,
            controller.signal,
          );
          const updates = new Map<string, Partial<UploadQueueItem>>();
          res.items.forEach((item, index) => {
            const target = batch[index];
            if (!target) return;
            const doc = item.document;
            if (item.error || !doc) {
              updates.set(target.localId, {
                status: "failed",
                progress: 0,
                error: item.error || "Upload failed.",
                errorCode: item.error_code,
                requiresPassword: item.error_code === "PASSWORD_REQUIRED" || Boolean(doc?.requires_password),
                document: doc,
                stageMessage: null,
              });
              pushNotification({
                tone: item.error_code === "PASSWORD_REQUIRED" ? "warning" : "error",
                title: item.error_code === "PASSWORD_REQUIRED" ? "Password required" : "Couldn't upload file",
                message: `${doc?.original_name || item.filename}: ${item.error}`,
                filename: item.filename,
                documentId: doc?.id,
              });
              return;
            }
            if (item.duplicate) {
              updates.set(target.localId, {
                status: "duplicate",
                progress: 100,
                stageMessage: "Already in library",
                duplicate: true,
                document: doc,
                file: null,
              });
              return;
            }
            updates.set(target.localId, {
              status: doc.status,
              progress: doc.status === "ready" ? 100 : Math.max(10, doc.progress_pct || 8),
              stageMessage: doc.stage_message || "Queued",
              error: doc.error_message,
              errorCode: null,
              document: doc,
              requiresPassword: Boolean(doc.requires_password),
            });
          });
          commitQueue((prev) => prev.map((q) => (updates.has(q.id) ? { ...q, ...updates.get(q.id) } : q)));
        } catch (error) {
          const aborted = error instanceof DOMException && error.name === "AbortError";
          const message =
            error instanceof ApiError ? error.message : "Couldn't upload these files. Please try again.";
          commitQueue((prev) =>
            prev.map((q) =>
              batchIds.has(q.id) && q.status === "uploading"
                ? {
                    ...q,
                    status: aborted ? "canceled" : "failed",
                    progress: 0,
                    stageMessage: null,
                    error: aborted ? "Upload canceled." : message,
                    errorCode: error instanceof ApiError ? error.code || null : null,
                  }
                : q,
            ),
          );
          if (!aborted) {
            toast.error("Upload failed", message);
          }
        } finally {
          controllersRef.current.delete(batch[0].localId);
        }
      }
    },
    [commitQueue, pushNotification, toast],
  );

  const cancelItem = useCallback(
    (id: string) => {
      const item = queueRef.current.find((q) => q.id === id);
      if (!item) return;
      if (item.status === "uploading") {
        // Abort the underlying request only when this item is the sole file in its batch.
        const controller = controllersRef.current.get(id);
        if (controller) controller.abort();
      }
      commitQueue((prev) => prev.filter((q) => q.id !== id));
    },
    [commitQueue],
  );

  const removeItem = useCallback(
    (id: string) => {
      commitQueue((prev) => prev.filter((q) => q.id !== id));
    },
    [commitQueue],
  );

  const clearCompleted = useCallback(() => {
    commitQueue((prev) => prev.filter((q) => !["ready", "duplicate", "canceled"].includes(q.status)));
  }, [commitQueue]);

  const retryItem = useCallback(
    async (id: string) => {
      const item = queueRef.current.find((q) => q.id === id);
      if (!item) return;
      if (item.document && !item.requiresPassword && !item.file) {
        try {
          const data = await api.documents.reindex(item.document.id);
          const doc = data.document;
          commitQueue((prev) =>
            prev.map((q) =>
              q.id === id
                ? {
                    ...q,
                    status: doc.status,
                    progress: Math.max(4, doc.progress_pct || 4),
                    stageMessage: doc.stage_message || "Queued",
                    error: doc.error_message,
                    errorCode: null,
                    document: doc,
                  }
                : q,
            ),
          );
          toast.info("Re-indexing started", item.filename);
        } catch (error) {
          toast.error("Couldn't re-index PDF", error instanceof Error ? error.message : undefined);
        }
        return;
      }
      if (item.file) {
        commitQueue((prev) => prev.filter((q) => q.id !== id));
        await uploadFiles([item.file], { collectionId: item.collectionId });
      }
    },
    [commitQueue, toast, uploadFiles],
  );

  const unlockItem = useCallback(
    async (id: string, password: string): Promise<boolean> => {
      const item = queueRef.current.find((q) => q.id === id);
      if (!item?.document) return false;
      const docId = item.document.id;
      commitQueue((prev) => prev.map((q) => (q.id === id ? { ...q, unlocking: true, passwordError: null } : q)));
      try {
        const data = await api.documents.unlock(docId, password);
        const doc = data.document;
        const stillLocked = Boolean(doc.requires_password) && doc.status === "failed";
        commitQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? {
                  ...q,
                  unlocking: false,
                  passwordError: stillLocked ? doc.error_message || "That password didn't unlock the PDF. Please try again." : null,
                  requiresPassword: stillLocked,
                  error: doc.error_message,
                  errorCode: null,
                  document: doc,
                  status: doc.status,
                  progress: Math.max(4, doc.progress_pct || 4),
                  stageMessage: doc.stage_message || "Queued",
                }
              : q,
          ),
        );
        bumpDataVersion();
        return !stillLocked;
      } catch (error) {
        const message = error instanceof ApiError ? error.message : "Couldn't unlock this PDF. Please try again.";
        commitQueue((prev) => prev.map((q) => (q.id === id ? { ...q, unlocking: false, passwordError: message } : q)));
        return false;
      }
    },
    [bumpDataVersion, commitQueue],
  );

  // Gentle simulated progress while a file is uploading.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!queueRef.current.some((q) => q.status === "uploading")) return;
      commitQueue((prev) =>
        prev.map((q) =>
          q.status === "uploading"
            ? { ...q, progress: Math.min(92, Math.max(q.progress + 1, Math.round(q.progress + (92 - q.progress) * 0.09))) }
            : q,
        ),
      );
    }, 420);
    return () => clearInterval(timer);
  }, [commitQueue]);

  // Poll ingestion status for every queued/processing document.
  const processingKey = queue
    .filter((q) => q.document && isProcessingStatus(q.status))
    .map((q) => q.document!.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!processingKey) return;
    let cancelled = false;
    const ids = processingKey.split(",");

    const tick = async () => {
      const results = await Promise.allSettled(ids.map((docId) => api.documents.get(docId)));
      if (cancelled) return;
      const docs = new Map<string, DocumentOut>();
      for (const result of results) {
        if (result.status === "fulfilled" && result.value?.document) {
          docs.set(result.value.document.id, result.value.document);
        }
      }
      if (docs.size === 0) return;
      const finished: { item: UploadQueueItem; doc: DocumentOut }[] = [];
      let changed = false;
      const next = queueRef.current.map((item) => {
        if (!item.document) return item;
        const doc = docs.get(item.document.id);
        if (!doc) return item;
        if (
          doc.status === item.status &&
          doc.progress_pct === item.progress &&
          doc.stage_message === item.stageMessage &&
          doc.error_message === item.error &&
          Boolean(doc.requires_password) === item.requiresPassword
        ) {
          return item;
        }
        changed = true;
        const locked = Boolean(doc.requires_password);
        const updated: UploadQueueItem = {
          ...item,
          document: doc,
          status: doc.status,
          progress: doc.progress_pct,
          stageMessage: doc.stage_message,
          error: doc.error_message,
          requiresPassword: locked,
          // If an unlock attempt failed asynchronously, bring the password form back
          // with the server's explanation instead of collapsing to a plain retry.
          ...(locked && doc.status === "failed"
            ? { unlocking: false, passwordError: item.unlocking ? doc.error_message : item.passwordError }
            : {}),
        };
        // Only celebrate/fail once per item, when it first reaches a terminal state.
        if ((doc.status === "ready" || doc.status === "failed") && item.status !== doc.status) {
          finished.push({ item: updated, doc });
        }
        return updated;
      });
      if (changed) commitQueue(next);

      if (finished.length > 0) {
        let readyCount = 0;
        const readyNames: string[] = [];
        for (const { item, doc } of finished) {
          if (doc.status === "ready") {
            readyCount += 1;
            readyNames.push(doc.title || doc.original_name);
            pushNotification({
              tone: "success",
              title: "Ready to chat",
              message: `${doc.title || doc.original_name} · ${pluralize(doc.page_count || 0, "page")} indexed`,
              filename: doc.original_name,
              documentId: doc.id,
            });
          } else {
            pushNotification({
              tone: "error",
              title: "Indexing failed",
              message: `${doc.title || doc.original_name}: ${doc.error_message || "This PDF couldn't be processed."}`,
              filename: doc.original_name,
              documentId: doc.id,
              retryItemId: doc.requires_password ? undefined : item.id,
            });
          }
        }
        bumpDataVersion();
        if (readyCount === 1) toast.success("PDF ready to chat", readyNames[0]);
        else if (readyCount > 1) toast.success(`${readyCount} PDFs ready to chat`, "They're now available in your library.");
      }
    };

    void tick();
    const timer = setInterval(() => void tick(), 950);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [processingKey, bumpDataVersion, commitQueue, pushNotification, toast]);

  // Abort outstanding requests on unmount.
  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      controllers.forEach((controller) => controller.abort());
      controllers.clear();
    };
  }, []);

  const markNotificationsRead = useCallback(() => {
    setNotifications((prev) => (prev.some((n) => !n.read) ? prev.map((n) => ({ ...n, read: true })) : prev));
  }, []);

  const clearNotifications = useCallback(() => setNotifications([]), []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const retryFromNotification = useCallback(
    async (id: string) => {
      const target = notifications.find((n) => n.id === id);
      if (!target) return;
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (target.retryItemId) {
        setSheetOpen(true);
        await retryItem(target.retryItemId);
      }
    },
    [notifications, retryItem],
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  const value = useMemo<UploadContextValue>(
    () => ({
      queue,
      sheetOpen,
      openSheet: () => setSheetOpen(true),
      closeSheet: () => setSheetOpen(false),
      uploadFiles,
      cancelItem,
      retryItem,
      removeItem,
      clearCompleted,
      unlockItem,
      notifications,
      unreadCount,
      markNotificationsRead,
      clearNotifications,
      dismissNotification,
      retryFromNotification,
      dataVersion,
      bumpDataVersion,
    }),
    [
      queue,
      sheetOpen,
      uploadFiles,
      cancelItem,
      retryItem,
      removeItem,
      clearCompleted,
      unlockItem,
      notifications,
      unreadCount,
      markNotificationsRead,
      clearNotifications,
      dismissNotification,
      retryFromNotification,
      dataVersion,
      bumpDataVersion,
    ],
  );

  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function useUpload(): UploadContextValue {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error("useUpload must be used inside UploadProvider");
  return ctx;
}

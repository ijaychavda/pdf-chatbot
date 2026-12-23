import { createSSEParser } from "@/lib/sse";
import type {
  AdminOverview,
  AdminSessionListResponse,
  AdminUserDetail,
  AdminUserListResponse,
  AdminUserRow,
  AuditLogListResponse,
  AuthProviders,
  CollectionOut,
  ConversationCard,
  ConversationDetail,
  ConversationListResponse,
  DashboardSummary,
  DocumentListResponse,
  DocumentOut,
  DoneEvent,
  HealthOut,
  ImpersonationInfo,
  Preferences,
  PublicConfig,
  QuizAttemptOut,
  QuizConfig,
  QuizHistoryResponse,
  QuizResult,
  QuizStats,
  SavedListResponse,
  SavedNote,
  ScopeMode,
  SourcesEvent,
  StreamErrorEvent,
  UploadResponse,
  User,
  UserSessionOut,
} from "@/lib/types";

export const API_BASE = "/backend/api/v1";
export const BACKEND_BASE = "/backend";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getCsrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)pdfchat_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

let sessionExpiredHandler: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

function extractErrorMessage(status: number, body: unknown): { message: string; code?: string } {
  const fallback =
    status === 429
      ? "Too many requests. Please wait a moment and try again."
      : status >= 500
        ? "The server ran into a problem. Please try again."
        : `Request failed (${status}).`;
  if (!body) return { message: fallback };
  if (typeof body === "string") return { message: body || fallback };
  if (typeof body !== "object") return { message: fallback };
  const record = body as Record<string, unknown>;
  const detail = record.detail;
  const code = typeof record.code === "string" ? record.code : undefined;
  if (typeof detail === "string") return { message: detail, code };
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          let msg = typeof rec.msg === "string" ? rec.msg : "";
          msg = msg.replace(/^Value error,\s*/i, "");
          const loc = Array.isArray(rec.loc) ? rec.loc.filter((p) => p !== "body").join(".") : "";
          if (msg) return loc && !/password|email|name|content|token/i.test(msg) ? `${loc}: ${msg}` : msg;
        }
        return "";
      })
      .filter(Boolean);
    if (messages.length) return { message: messages.join(" "), code };
  }
  if (typeof record.message === "string") return { message: record.message, code };
  return { message: fallback, code };
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    const text = await res.text();
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const { message, code } = extractErrorMessage(res.status, body);
  return new ApiError(message, res.status, code, body);
}

let refreshPromise: Promise<boolean> | null = null;

export async function tryRefreshSession(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const headers: Record<string, string> = { Accept: "application/json" };
        const csrf = getCsrfToken();
        if (csrf) headers["X-CSRF-Token"] = csrf;
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers,
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        // Allow a subsequent refresh attempt after this one settles.
        window.setTimeout(() => {
          refreshPromise = null;
        }, 50);
      }
    })();
  }
  return refreshPromise;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
  skipAuthRetry?: boolean;
}

function buildHeaders(options: RequestOptions, hasJsonBody: boolean): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const method = options.method ?? "GET";
  if (hasJsonBody) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  return headers;
}

async function request<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  const method = options.method ?? "GET";
  const hasJsonBody = options.body !== undefined && !options.formData;
  const headers = buildHeaders(options, hasJsonBody);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers,
      body: options.formData ? options.formData : hasJsonBody ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the server. Check your connection and make sure the API is running.", 0, "NETWORK_ERROR");
  }

  if (res.status === 401 && !retried && !options.skipAuthRetry) {
    const refreshed = await tryRefreshSession();
    if (refreshed) return request<T>(path, options, true);
    sessionExpiredHandler?.();
  }

  if (!res.ok) throw await parseErrorResponse(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

async function requestBlob(
  path: string,
  options: RequestOptions = {},
  retried = false,
): Promise<{ blob: Blob; filename: string | null; contentType: string }> {
  const method = options.method ?? "GET";
  const hasJsonBody = options.body !== undefined;
  const headers = buildHeaders(options, hasJsonBody);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers,
      body: hasJsonBody ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0, "NETWORK_ERROR");
  }
  if (res.status === 401 && !retried) {
    const refreshed = await tryRefreshSession();
    if (refreshed) return requestBlob(path, options, true);
    sessionExpiredHandler?.();
  }
  if (!res.ok) throw await parseErrorResponse(res);
  const disposition = res.headers.get("content-disposition") || "";
  let filename: string | null = null;
  const star = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const plain = disposition.match(/filename="?([^";]+)"?/i);
  if (star) {
    try {
      filename = decodeURIComponent(star[1]);
    } catch {
      filename = star[1];
    }
  } else if (plain) {
    filename = plain[1];
  }
  return { blob: await res.blob(), filename, contentType: res.headers.get("content-type") || "" };
}

function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/* ------------------------------------------------------------------ payload types */

export interface DocumentListParams {
  search?: string;
  status?: string;
  collection_id?: string;
  tag?: string;
  sort?: "newest" | "oldest" | "name" | "size" | "pages";
  limit?: number;
  offset?: number;
}

export interface ConversationListParams {
  search?: string;
  collection_id?: string;
  document_id?: string;
  filter?: "active" | "archived" | "all";
  pinned?: boolean;
  sort?: "recent" | "oldest" | "title";
  limit?: number;
  offset?: number;
}

export interface ConversationScopePayload {
  scope_mode?: ScopeMode;
  collection_id?: string | null;
  document_ids?: string[];
}

export interface SavedListParams {
  search?: string;
  tag?: string;
  document_id?: string;
  limit?: number;
  offset?: number;
}

export interface AdminUserListParams {
  search?: string;
  role?: string;
  status?: string;
  plan_tier?: string;
  email_verified?: boolean;
  created_from?: string;
  created_to?: string;
  storage_min_pct?: number;
  storage_max_pct?: number;
  sort?: "created_desc" | "created_asc" | "name" | "email" | "last_login" | "storage";
  limit?: number;
  offset?: number;
}

export interface AdminUserCreatePayload {
  email: string;
  full_name: string;
  password?: string;
  role?: string;
  plan_tier?: string;
  storage_quota_bytes?: number;
  daily_chat_limit?: number | null;
  daily_quiz_limit?: number | null;
  max_file_mb_override?: number | null;
  email_verified?: boolean;
  force_password_reset?: boolean;
}

export interface AdminUserUpdatePayload {
  full_name?: string;
  email?: string;
  role?: string;
  plan_tier?: string;
  storage_quota_bytes?: number;
  daily_chat_limit?: number | null;
  daily_quiz_limit?: number | null;
  max_file_mb_override?: number | null;
  email_verified?: boolean;
  force_password_reset?: boolean;
}

export interface AdminAuditListParams {
  actor_user_id?: string;
  action?: string;
  target_type?: string;
  target_id?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  offset?: number;
}

export interface AdminSessionListParams {
  search?: string;
  user_id?: string;
  limit?: number;
  offset?: number;
}

export interface AdminBulkPayload {
  action: "suspend" | "activate" | "change_plan" | "adjust_quota" | "soft_delete";
  user_ids: string[];
  reason?: string;
  plan_tier?: string;
  storage_quota_bytes?: number;
}

export interface StreamCallbacks {
  onSources?: (data: SourcesEvent) => void;
  onToken?: (text: string) => void;
  onReplace?: (content: string) => void;
  onCitation?: (data: { num: number; offset: number }) => void;
  onDone?: (data: DoneEvent) => void;
  onError?: (data: StreamErrorEvent) => void;
}

/* ------------------------------------------------------------------ api surface */

export const api = {
  auth: {
    providers: () => request<AuthProviders>("/auth/providers"),
    login: (payload: { email: string; password: string; remember: boolean }) =>
      request<{ user: User; csrf_token: string }>("/auth/login", {
        method: "POST",
        body: payload,
        skipAuthRetry: true,
      }),
    register: (payload: { full_name: string; email: string; password: string; remember?: boolean }) =>
      request<{ user: User; csrf_token: string }>("/auth/register", {
        method: "POST",
        body: payload,
        skipAuthRetry: true,
      }),
    logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST", skipAuthRetry: true }),
    forgotPassword: (email: string) =>
      request<{ message: string; reset_token?: string; reset_url?: string; expires_in_minutes?: number }>(
        "/auth/forgot-password",
        { method: "POST", body: { email }, skipAuthRetry: true },
      ),
    resetPassword: (token: string, password: string) =>
      request<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: { token, password },
        skipAuthRetry: true,
      }),
    oauth: (provider: "google" | "apple") =>
      request<never>(`/auth/oauth/${provider}`, { method: "POST", body: {}, skipAuthRetry: true }),
  },

  me: {
    get: () => request<{ user: User; impersonating?: ImpersonationInfo | null }>("/me"),
    update: (payload: { full_name?: string; avatar_url?: string | null; preferences?: Partial<Preferences> }) =>
      request<{ user: User }>("/me", { method: "PATCH", body: payload }),
    changePassword: (current_password: string, new_password: string) =>
      request<{ message: string }>("/me/change-password", {
        method: "POST",
        body: { current_password, new_password },
      }),
    sessions: () => request<{ items: UserSessionOut[] }>("/me/sessions"),
    revokeSession: (sessionId: string) =>
      request<{ ok: boolean; signed_out: boolean }>(`/me/sessions/${sessionId}`, { method: "DELETE" }),
    deleteAllChats: () => request<{ ok: boolean; deleted: number }>("/me/chats", { method: "DELETE" }),
    exportAccount: () => requestBlob("/me/export"),
    deleteAccount: (password: string) =>
      request<{ ok: boolean }>("/me", { method: "DELETE", body: { password }, skipAuthRetry: true }),
  },

  dashboard: {
    summary: () => request<DashboardSummary>("/dashboard/summary"),
  },

  documents: {
    list: (params: DocumentListParams = {}) =>
      request<DocumentListResponse>(`/documents${toQuery({ ...params })}`),
    get: (id: string) => request<{ document: DocumentOut }>(`/documents/${id}`),
    upload: (files: File[], collectionId?: string | null, signal?: AbortSignal) => {
      const form = new FormData();
      for (const file of files) form.append("files", file, file.name);
      if (collectionId) form.append("collection_id", collectionId);
      return request<UploadResponse>("/documents/upload", { method: "POST", formData: form, signal });
    },
    update: (
      id: string,
      payload: { title?: string; collection_id?: string | null; tags?: string[] },
    ) => request<{ document: DocumentOut }>(`/documents/${id}`, { method: "PATCH", body: payload }),
    unlock: (id: string, password: string) =>
      request<{ document: DocumentOut }>(`/documents/${id}/unlock`, { method: "POST", body: { password } }),
    reindex: (id: string) => request<{ document: DocumentOut }>(`/documents/${id}/reindex`, { method: "POST" }),
    remove: (id: string) => request<{ ok: boolean }>(`/documents/${id}`, { method: "DELETE" }),
    fileUrl: (id: string, download = false) =>
      `${API_BASE}/documents/${id}/file${download ? "?download=1" : ""}`,
  },

  collections: {
    list: () => request<{ items: CollectionOut[] }>("/collections"),
    get: (id: string) => request<{ collection: CollectionOut; documents: DocumentOut[] }>(`/collections/${id}`),
    create: (payload: { name: string; color?: string; icon?: string }) =>
      request<{ collection: CollectionOut }>("/collections", { method: "POST", body: payload }),
    update: (id: string, payload: { name?: string; color?: string; icon?: string }) =>
      request<{ collection: CollectionOut }>(`/collections/${id}`, { method: "PATCH", body: payload }),
    remove: (id: string) => request<{ ok: boolean }>(`/collections/${id}`, { method: "DELETE" }),
  },

  conversations: {
    list: (params: ConversationListParams = {}) =>
      request<ConversationListResponse>(`/conversations${toQuery({ ...params })}`),
    create: (payload: {
      title?: string;
      scope_mode: ScopeMode;
      collection_id?: string | null;
      document_ids?: string[];
    }) => request<ConversationDetail>("/conversations", { method: "POST", body: payload }),
    get: (id: string) => request<ConversationDetail>(`/conversations/${id}`),
    update: (
      id: string,
      payload: {
        title?: string;
        scope_mode?: ScopeMode;
        collection_id?: string | null;
        document_ids?: string[];
        is_pinned?: boolean;
        is_archived?: boolean;
      },
    ) => request<ConversationDetail>(`/conversations/${id}`, { method: "PATCH", body: payload }),
    remove: (id: string) => request<{ ok: boolean }>(`/conversations/${id}`, { method: "DELETE" }),
    export: (id: string, format: "md" | "txt" | "pdf") =>
      requestBlob(`/conversations/${id}/export`, { method: "POST", body: { format } }),
    feedback: (messageId: string, feedback: 1 | -1 | null) =>
      request<{ message: string; feedback: 1 | -1 | null }>(`/messages/${messageId}/feedback`, {
        method: "PATCH",
        body: { feedback },
      }),
  },

  saved: {
    list: (params: SavedListParams = {}) => request<SavedListResponse>(`/saved${toQuery({ ...params })}`),
    create: (payload: { message_id?: string; title?: string; content?: string; tags?: string[] }) =>
      request<{ note: SavedNote; duplicate: boolean }>("/saved", { method: "POST", body: payload }),
    update: (id: string, payload: { title?: string; tags?: string[] }) =>
      request<{ note: SavedNote }>(`/saved/${id}`, { method: "PATCH", body: payload }),
    remove: (id: string) => request<{ ok: boolean }>(`/saved/${id}`, { method: "DELETE" }),
  },

  quiz: {
    config: () => request<QuizConfig>("/quiz/config"),
    generate: (payload: QuizConfig) =>
      request<QuizAttemptOut>("/quiz/generate", { method: "POST", body: payload }),
    get: (attemptId: string) => request<QuizAttemptOut>(`/quiz/${attemptId}`),
    submit: (attemptId: string, answers: Record<string, string>) =>
      request<QuizResult>(`/quiz/${attemptId}/submit`, { method: "POST", body: { answers } }),
    history: (params: { limit?: number; offset?: number } = {}) =>
      request<QuizHistoryResponse>(`/quiz/history${toQuery({ ...params })}`),
    stats: () => request<QuizStats>("/quiz/stats"),
    remove: (attemptId: string) => request<void>(`/quiz/${attemptId}`, { method: "DELETE" }),
  },

  config: {
    public: () => request<PublicConfig>("/config/public"),
  },

  admin: {
    overview: () => request<AdminOverview>("/admin/overview"),
    users: {
      list: (params: AdminUserListParams = {}) =>
        request<AdminUserListResponse>(`/admin/users${toQuery({ ...params })}`),
      get: (id: string) => request<AdminUserDetail>(`/admin/users/${id}`),
      create: (payload: AdminUserCreatePayload) =>
        request<{ user: AdminUserRow; temporary_password: string | null }>("/admin/users", {
          method: "POST",
          body: payload,
        }),
      update: (id: string, payload: AdminUserUpdatePayload) =>
        request<{ user: AdminUserRow }>(`/admin/users/${id}`, { method: "PATCH", body: payload }),
      suspend: (id: string, reason: string) =>
        request<{ user: AdminUserRow; sessions_revoked: number }>(`/admin/users/${id}/suspend`, {
          method: "POST",
          body: { reason },
        }),
      activate: (id: string) =>
        request<{ user: AdminUserRow }>(`/admin/users/${id}/activate`, { method: "POST" }),
      resetPassword: (id: string, force_reset = false) =>
        request<{
          reset_token: string;
          reset_url: string;
          expires_in_minutes: number;
          force_reset: boolean;
          sessions_revoked: number;
        }>(`/admin/users/${id}/reset-password`, { method: "POST", body: { force_reset } }),
      revokeSessions: (id: string, sessionId?: string) =>
        request<{ ok: boolean; revoked: number }>(
          `/admin/users/${id}/revoke-sessions${toQuery({ session_id: sessionId })}`,
          { method: "POST" },
        ),
      impersonate: (id: string) =>
        request<{ impersonating: AdminUserRow; expires_at: string | null; csrf_token: string }>(
          `/admin/users/${id}/impersonate`,
          { method: "POST" },
        ),
      stopImpersonation: () =>
        request<{ stopped: boolean; user: User; csrf_token: string }>("/admin/impersonation/stop", {
          method: "POST",
        }),
      remove: (id: string, payload: { password: string }, mode: "soft" | "hard" = "soft") =>
        request<{ ok: boolean; mode: "soft" | "hard"; deleted_files?: number; sessions_revoked?: number }>(
          `/admin/users/${id}${toQuery({ mode })}`,
          { method: "DELETE", body: payload },
        ),
      bulk: (payload: AdminBulkPayload) =>
        request<{ updated: string[]; skipped: Array<{ id: string; reason: string }> }>(
          "/admin/users/bulk",
          { method: "POST", body: payload },
        ),
      export: (params: AdminUserListParams = {}, format: "csv" | "json" = "csv") =>
        requestBlob(`/admin/users/export${toQuery({ ...params, format })}`),
    },
    auditLogs: {
      list: (params: AdminAuditListParams = {}) =>
        request<AuditLogListResponse>(`/admin/audit-logs${toQuery({ ...params })}`),
      export: (params: AdminAuditListParams = {}, format: "csv" | "json" = "csv") =>
        requestBlob(`/admin/audit-logs/export${toQuery({ ...params, format })}`),
    },
    sessions: {
      list: (params: AdminSessionListParams = {}) =>
        request<AdminSessionListResponse>(`/admin/sessions${toQuery({ ...params })}`),
      revoke: (id: string) =>
        request<{ ok: boolean; revoked: boolean; signed_out: boolean }>(`/admin/sessions/${id}`, {
          method: "DELETE",
        }),
    },
  },
};

export async function fetchHealth(): Promise<HealthOut> {
  const res = await fetch(`${BACKEND_BASE}/health`, { cache: "no-store" });
  if (!res.ok) throw new ApiError("Health check failed", res.status);
  return (await res.json()) as HealthOut;
}

/**
 * Stream a chat response (new message or regenerate) over SSE using fetch + ReadableStream.
 * Handles one automatic token refresh on 401.
 */
export async function streamChat(
  conversationId: string,
  options: {
    content?: string;
    regenerate?: boolean;
    signal?: AbortSignal;
    callbacks: StreamCallbacks;
  },
  retried = false,
): Promise<void> {
  const { callbacks, signal } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const csrf = getCsrfToken();
  if (csrf) headers["X-CSRF-Token"] = csrf;

  const url = `${API_BASE}/conversations/${conversationId}/${options.regenerate ? "regenerate" : "messages"}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers,
      body: options.regenerate ? undefined : JSON.stringify({ content: options.content ?? "" }),
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0, "NETWORK_ERROR");
  }

  if (res.status === 401 && !retried) {
    const refreshed = await tryRefreshSession();
    if (refreshed) return streamChat(conversationId, options, true);
    sessionExpiredHandler?.();
  }
  if (!res.ok) throw await parseErrorResponse(res);
  if (!res.body) throw new ApiError("The server returned an empty stream.", 500, "EMPTY_STREAM");

  const parser = createSSEParser((event, data) => {
    const payload = (data ?? {}) as Record<string, unknown>;
    switch (event) {
      case "sources":
        callbacks.onSources?.(payload as unknown as SourcesEvent);
        break;
      case "token":
        if (typeof payload.text === "string") callbacks.onToken?.(payload.text);
        break;
      case "replace":
        if (typeof payload.content === "string") callbacks.onReplace?.(payload.content);
        break;
      case "citation":
        callbacks.onCitation?.(payload as unknown as { num: number; offset: number });
        break;
      case "done":
        callbacks.onDone?.(payload as unknown as DoneEvent);
        break;
      case "error":
        callbacks.onError?.(payload as unknown as StreamErrorEvent);
        break;
      default:
        break;
    }
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      parser.feed(decoder.decode(value, { stream: true }));
    }
    parser.feed(decoder.decode());
    parser.flush();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("The connection was interrupted while streaming the answer.", 0, "STREAM_INTERRUPTED");
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

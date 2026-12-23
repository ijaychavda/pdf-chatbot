import { createSSEParser } from "@/lib/sse";
import type {
  AdminDeckRow,
  AdminDocumentRow,
  AdminHealthDetail,
  AdminJobRow,
  AdminListResponse,
  AdminOverview,
  AdminPromptTemplateRow,
  AdminSessionListResponse,
  AdminShareRow,
  AdminUserDetail,
  AdminUserListResponse,
  AdminUserRow,
  AdminWorkspaceRow,
  AnnouncementRow,
  ApiKeyOut,
  AuditLogListResponse,
  AuthProviders,
  CollectionOut,
  CompareMatrix,
  ConversationCard,
  ConversationDetail,
  ConversationListResponse,
  DashboardSummary,
  DocumentListResponse,
  DocumentOut,
  DoneEvent,
  FeatureFlagRow,
  Flashcard,
  FlashcardDeck,
  FlashcardStats,
  HealthOut,
  ImpersonationInfo,
  MfaStatus,
  PlanRow,
  Preferences,
  PromptTemplate,
  PublicConfig,
  PublicShareResponse,
  QuizAttemptOut,
  QuizConfig,
  QuizHistoryResponse,
  QuizResult,
  QuizStats,
  RagPlaygroundResponse,
  SavedListResponse,
  SavedNote,
  ScopeMode,
  SearchResponse,
  ShareLinkOut,
  SourcesEvent,
  StreamErrorEvent,
  StudyAnalytics,
  SystemSettingRow,
  UploadResponse,
  User,
  UserSessionOut,
  WebhookDeliveryOut,
  WebhookOut,
  WorkspaceDetail,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceOut,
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

export interface ComparePayload {
  document_ids: string[];
  criteria?: string[];
}

export interface FlashcardDeckPayload {
  title: string;
  description?: string | null;
  document_id?: string | null;
}

export interface AdminContentListParams {
  search?: string;
  status?: string;
  owner_id?: string;
  limit?: number;
  offset?: number;
}

export interface AdminJobListParams {
  status?: string;
  stage?: string;
  owner_id?: string;
  document_id?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

/* ------------------------------------------------------------------ api surface */

export const api = {
  auth: {
    providers: () => request<AuthProviders>("/auth/providers"),
    login: (payload: { email: string; password: string; remember: boolean; mfa_code?: string; recovery_code?: string }) =>
      request<{ user: User; csrf_token: string }>("/auth/login", {
        method: "POST",
        body: payload,
        skipAuthRetry: true,
      }),
    register: (payload: { full_name: string; email: string; password: string; remember?: boolean; invite_token?: string }) =>
      request<{ user: User; csrf_token: string; verify_token?: string; verify_url?: string }>("/auth/register", {
        method: "POST",
        body: payload,
        skipAuthRetry: true,
      }),
    requestEmailVerification: () =>
      request<{ message: string; email_verified: boolean; verify_token?: string; verify_url?: string }>(
        "/auth/verify-email/request",
        { method: "POST" },
      ),
    verifyEmail: (token: string) =>
      request<{ message: string; email_verified: boolean }>("/auth/verify-email", {
        method: "POST",
        body: { token },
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
    importUrl: (url: string, collectionId?: string | null) =>
      request<{ document: DocumentOut; duplicate?: boolean }>("/documents/import-url", {
        method: "POST",
        body: { url, collection_id: collectionId },
      }),
    bulk: (payload: { document_ids: string[]; collection_id?: string | null; add_tags?: string[]; remove_tags?: string[]; reindex?: boolean }) =>
      request<{ updated: number }>("/documents/bulk", { method: "POST", body: payload }),
    bulkZip: (files: File[], collectionId?: string | null) => {
      const form = new FormData();
      for (const file of files) form.append("file", file, file.name);
      if (collectionId) form.append("collection_id", collectionId);
      return request<UploadResponse>("/documents/bulk-zip", { method: "POST", formData: form });
    },
    versions: (id: string) =>
      request<{ items: DocumentOut[] }>(`/documents/${id}/versions`),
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
    list: (params: SavedListParams & { folder?: string } = {}) => request<SavedListResponse>(`/saved${toQuery({ ...params })}`),
    create: (payload: { message_id?: string; title?: string; content?: string; tags?: string[]; folder?: string | null; citations?: unknown[] }) =>
      request<{ note: SavedNote; duplicate: boolean }>("/saved", { method: "POST", body: payload }),
    update: (id: string, payload: { title?: string; tags?: string[]; content?: string; folder?: string | null; citations?: unknown[] }) =>
      request<{ note: SavedNote }>(`/saved/${id}`, { method: "PATCH", body: payload }),
    remove: (id: string) => request<{ ok: boolean }>(`/saved/${id}`, { method: "DELETE" }),
    export: (id: string, format: "md" | "pdf" | "anki") =>
      requestBlob(`/saved/${id}/export?format=${format}`),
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
    saveProgress: (attemptId: string, payload: { answers?: Record<string, string>; deadline_at?: string | null }) =>
      request<QuizAttemptOut>(`/quiz/${attemptId}/progress`, { method: "PATCH", body: payload }),
    generateWeakAreas: () => request<QuizAttemptOut>("/quiz/weak-areas", { method: "POST" }),
    studyAnalytics: () => request<StudyAnalytics>("/quiz/study-analytics"),
  },

  prompts: {
    list: () => request<{ items: PromptTemplate[] }>("/prompts"),
  },

  compare: {
    run: (payload: ComparePayload) => request<CompareMatrix>("/compare", { method: "POST", body: payload }),
    export: (payload: ComparePayload & { format: "md" | "csv" | "pdf" }) =>
      requestBlob("/compare/export", { method: "POST", body: payload }),
  },

  search: {
    global: (params: { q: string; scope?: "all" | "docs" | "chats" | "notes" | "quizzes"; limit?: number }) =>
      request<SearchResponse>(`/search${toQuery({ ...params })}`),
  },

  flashcards: {
    decks: () => request<{ decks: FlashcardDeck[] }>("/flashcards/decks"),
    createDeck: (payload: FlashcardDeckPayload) =>
      request<{ deck: FlashcardDeck }>("/flashcards/decks", { method: "POST", body: payload }),
    updateDeck: (id: string, payload: { title?: string; description?: string | null }) =>
      request<{ deck: FlashcardDeck }>(`/flashcards/decks/${id}`, { method: "PATCH", body: payload }),
    deleteDeck: (id: string) => request<{ ok: boolean }>(`/flashcards/decks/${id}`, { method: "DELETE" }),
    generate: (deckId: string, payload: { source: "document" | "saved_note" | "quiz_mistakes"; source_id: string; limit?: number }) =>
      request<{ deck: FlashcardDeck; created: number }>(`/flashcards/decks/${deckId}/generate`, {
        method: "POST",
        body: payload,
      }),
    cards: (deckId: string, params: { due?: boolean; limit?: number } = {}) =>
      request<{ deck: FlashcardDeck; cards: Flashcard[] }>(`/flashcards/decks/${deckId}/cards${toQuery({ ...params })}`),
    createCard: (deckId: string, payload: { front: string; back: string; document_id?: string | null; page_number?: number | null; snippet?: string | null }) =>
      request<{ card: Flashcard }>(`/flashcards/decks/${deckId}/cards`, { method: "POST", body: payload }),
    updateCard: (cardId: string, payload: { front?: string; back?: string }) =>
      request<{ card: Flashcard }>(`/flashcards/cards/${cardId}`, { method: "PATCH", body: payload }),
    deleteCard: (cardId: string) => request<{ ok: boolean }>(`/flashcards/cards/${cardId}`, { method: "DELETE" }),
    review: (cardId: string, quality: number) =>
      request<{ card: Flashcard }>(`/flashcards/cards/${cardId}/review`, { method: "POST", body: { quality } }),
    due: (limit = 50) => request<{ cards: Flashcard[] }>(`/flashcards/due${toQuery({ limit })}`),
    stats: () => request<FlashcardStats>("/flashcards/stats"),
    exportDeck: (deckId: string) => requestBlob(`/flashcards/decks/${deckId}/export`),
  },

  shares: {
    list: () => request<{ items: ShareLinkOut[] }>("/shares"),
    create: (payload: { resource_type: "conversation" | "saved_note" | "quiz" | "document" | "collection"; resource_id: string; password?: string; expires_in_days?: number }) =>
      request<{ share: ShareLinkOut }>("/shares", { method: "POST", body: payload }),
    revoke: (id: string) => request<{ ok: boolean }>(`/shares/${id}`, { method: "DELETE" }),
  },

  workspaces: {
    list: () => request<{ items: WorkspaceOut[] }>("/workspaces"),
    create: (name: string) => request<{ workspace: WorkspaceOut }>("/workspaces", { method: "POST", body: { name } }),
    get: (id: string) => request<WorkspaceDetail>(`/workspaces/${id}`),
    update: (id: string, payload: { name?: string }) =>
      request<{ workspace: WorkspaceOut }>(`/workspaces/${id}`, { method: "PATCH", body: payload }),
    remove: (id: string) => request<{ ok: boolean }>(`/workspaces/${id}`, { method: "DELETE" }),
    addMember: (id: string, payload: { email: string; role: "editor" | "viewer" }) =>
      request<{ member: WorkspaceMember }>(`/workspaces/${id}/members`, { method: "POST", body: payload }),
    updateMember: (id: string, userId: string, role: "editor" | "viewer") =>
      request<{ member: WorkspaceMember }>(`/workspaces/${id}/members/${userId}`, { method: "PATCH", body: { role } }),
    removeMember: (id: string, userId: string) =>
      request<{ ok: boolean }>(`/workspaces/${id}/members/${userId}`, { method: "DELETE" }),
    invite: (id: string, payload: { email: string; role: "editor" | "viewer"; expires_in_days?: number }) =>
      request<{ invite: WorkspaceInvite; token: string }>(`/workspaces/${id}/invites`, { method: "POST", body: payload }),
    revokeInvite: (id: string, inviteId: string) =>
      request<{ ok: boolean }>(`/workspaces/${id}/invites/${inviteId}`, { method: "DELETE" }),
    pendingInvites: () => request<{ items: WorkspaceInvite[] }>("/workspaces/invites"),
    acceptInvite: (token: string) =>
      request<{ workspace: WorkspaceOut }>("/workspaces/invites/accept", { method: "POST", body: { token } }),
    attachDocument: (id: string, documentId: string) =>
      request<{ ok: boolean }>(`/workspaces/${id}/documents/${documentId}`, { method: "POST" }),
    detachDocument: (id: string, documentId: string) =>
      request<{ ok: boolean }>(`/workspaces/${id}/documents/${documentId}`, { method: "DELETE" }),
  },

  developer: {
    apiKeys: () => request<{ items: ApiKeyOut[] }>("/developer/api-keys"),
    createApiKey: (payload: { name: string; scopes?: string[]; expires_in_days?: number | null }) =>
      request<{ api_key: ApiKeyOut; key: string; secret: string }>("/developer/api-keys", { method: "POST", body: payload }),
    revokeApiKey: (id: string) => request<{ ok: boolean }>(`/developer/api-keys/${id}`, { method: "DELETE" }),
    webhooks: () => request<{ items: WebhookOut[]; available_events: string[] }>("/developer/webhooks"),
    createWebhook: (payload: { url: string; events: string[]; is_active?: boolean }) =>
      request<{ webhook: WebhookOut; secret: string }>("/developer/webhooks", { method: "POST", body: payload }),
    updateWebhook: (id: string, payload: { url?: string; events?: string[]; is_active?: boolean }) =>
      request<{ webhook: WebhookOut }>(`/developer/webhooks/${id}`, { method: "PATCH", body: payload }),
    deleteWebhook: (id: string) => request<{ ok: boolean }>(`/developer/webhooks/${id}`, { method: "DELETE" }),
    deliveries: (id: string) => request<{ items: WebhookDeliveryOut[] }>(`/developer/webhooks/${id}/deliveries`),
    testWebhook: (id: string) =>
      request<{ delivery: { id: string; event: string; status_code: number | null; success: boolean; attempts: number; response_excerpt: string | null } }>(
        `/developer/webhooks/${id}/test`,
        { method: "POST" },
      ),
  },

  mfa: {
    status: () => request<MfaStatus>("/mfa/status"),
    setup: () => request<{ secret: string; otpauth_url: string; recovery_codes: string[] }>("/mfa/setup", { method: "POST" }),
    enable: (code: string) => request<{ enabled: boolean }>("/mfa/enable", { method: "POST", body: { code } }),
    disable: (payload: { password?: string; code?: string; recovery_code?: string }) =>
      request<{ enabled: boolean }>("/mfa/disable", { method: "POST", body: payload }),
    regenerateRecoveryCodes: (payload: { password?: string; code?: string }) =>
      request<{ recovery_codes: string[] }>("/mfa/recovery-codes", { method: "POST", body: payload }),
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
    content: {
      documents: (params: AdminContentListParams = {}) =>
        request<AdminListResponse<AdminDocumentRow>>(`/admin/documents${toQuery({ ...params })}`),
      document: (id: string) => request<{ document: AdminDocumentRow }>(`/admin/documents/${id}`),
      updateDocument: (id: string, payload: { title?: string; collection_id?: string | null; tags?: string[] }) =>
        request<{ document: AdminDocumentRow }>(`/admin/documents/${id}`, { method: "PATCH", body: payload }),
      reindexDocument: (id: string) =>
        request<{ document: AdminDocumentRow }>(`/admin/documents/${id}/reindex`, { method: "POST" }),
      deleteDocument: (id: string, mode: "soft" | "hard" = "soft") =>
        request<{ ok: boolean }>(`/admin/documents/${id}${toQuery({ mode })}`, { method: "DELETE" }),
      collections: (params: AdminContentListParams = {}) =>
        request<AdminListResponse<CollectionOut & { owner?: { id: string; email: string; full_name: string } }>>(
          `/admin/collections${toQuery({ ...params })}`,
        ),
      deleteCollection: (id: string) =>
        request<{ ok: boolean }>(`/admin/collections/${id}`, { method: "DELETE" }),
      conversations: (params: AdminContentListParams = {}) =>
        request<AdminListResponse<ConversationCard & { owner?: { id: string; email: string; full_name: string } }>>(
          `/admin/conversations${toQuery({ ...params })}`,
        ),
      deleteConversation: (id: string) =>
        request<{ ok: boolean }>(`/admin/conversations/${id}`, { method: "DELETE" }),
      saved: (params: AdminContentListParams = {}) =>
        request<AdminListResponse<SavedNote & { owner?: { id: string; email: string; full_name: string } }>>(
          `/admin/saved${toQuery({ ...params })}`,
        ),
      deleteSaved: (id: string) => request<{ ok: boolean }>(`/admin/saved/${id}`, { method: "DELETE" }),
      quizzes: (params: AdminContentListParams = {}) =>
        request<AdminListResponse<{ id: string; title: string; owner: { id: string; email: string; full_name: string } | null; status: string; score: number; total: number; percentage: number; started_at: string | null }>>(
          `/admin/quizzes${toQuery({ ...params })}`,
        ),
      deleteQuiz: (id: string) => request<{ ok: boolean }>(`/admin/quizzes/${id}`, { method: "DELETE" }),
    },
    jobs: {
      list: (params: AdminJobListParams = {}) => request<AdminListResponse<AdminJobRow>>(`/admin/jobs${toQuery({ ...params })}`),
      retry: (id: string) => request<{ ok: boolean; job_id: string }>(`/admin/jobs/${id}/retry`, { method: "POST" }),
      retryFailed: () => request<{ ok: boolean; queued: number }>("/admin/jobs/retry-failed", { method: "POST" }),
      cancel: (id: string) => request<{ ok: boolean; status: string }>(`/admin/jobs/${id}/cancel`, { method: "POST" }),
      cleanup: (olderThanDays = 30) =>
        request<{ ok: boolean; deleted: number }>(`/admin/jobs/cleanup?older_than_days=${olderThanDays}`, { method: "DELETE" }),
      orphans: () => request<{ orphan_files: Array<{ key: string; size_bytes: number }>; missing_files: Array<{ document_id: string; title: string; storage_key: string }>; orphan_count: number; missing_count: number; total_orphan_bytes: number }>("/admin/storage/orphans"),
      cleanupStorage: (keys: string[], password: string) =>
        request<{ ok: boolean; deleted: string[]; skipped: string[]; deleted_count: number }>("/admin/storage/cleanup", {
          method: "POST",
          body: { keys, password },
        }),
    },
    ai: {
      settings: () => request<{ items: SystemSettingRow[] }>("/admin/settings"),
      updateSettings: (values: Record<string, unknown>) =>
        request<{ items: SystemSettingRow[]; updated: string[] }>("/admin/settings", { method: "PATCH", body: { values } }),
      testConnection: (kind: "llm" | "embedding" | "ocr") =>
        request<{ ok: boolean; message: string; detail?: string }>("/admin/settings/test-connection", { method: "POST", body: { kind } }),
      playground: (payload: { query: string; document_ids?: string[]; user_id?: string | null; top_n?: number }) =>
        request<RagPlaygroundResponse>("/admin/rag/playground", { method: "POST", body: payload }),
      feedback: (params: { kind?: string; status?: string; limit?: number; offset?: number } = {}) =>
        request<AdminListResponse<{ message_id: string; conversation_id: string; user: { id: string; email: string; full_name: string }; content: string; feedback: number | null; low_confidence: boolean; created_at: string | null; review_status: string; admin_note: string | null }>>(
          `/admin/feedback${toQuery({ ...params })}`,
        ),
      updateFeedback: (messageId: string, payload: { status: "open" | "reviewed" | "resolved"; admin_note?: string | null }) =>
        request<{ message_id: string; status: string; admin_note: string | null; updated_at: string | null }>(
          `/admin/feedback/${messageId}`,
          { method: "PATCH", body: payload },
        ),
      promptTemplates: () => request<{ items: AdminPromptTemplateRow[] }>("/admin/prompt-templates"),
      createPromptTemplate: (payload: { slug: string; title: string; category: string; body: string; is_global?: boolean; is_active?: boolean }) =>
        request<{ template: AdminPromptTemplateRow }>("/admin/prompt-templates", { method: "POST", body: payload }),
      updatePromptTemplate: (id: string, payload: Partial<{ slug: string; title: string; category: string; body: string; is_global: boolean; is_active: boolean }>) =>
        request<{ template: AdminPromptTemplateRow }>(`/admin/prompt-templates/${id}`, { method: "PATCH", body: payload }),
      deletePromptTemplate: (id: string) =>
        request<{ ok: boolean }>(`/admin/prompt-templates/${id}`, { method: "DELETE" }),
      timeseries: (metric = "messages", range: "7d" | "30d" | "90d" = "7d") =>
        request<{ metric: string; range: string; points: Array<{ date: string; value: number }> }>(
          `/admin/analytics/timeseries?metric=${metric}&range=${range}`,
        ),
      topUsers: (metric = "messages", range: "7d" | "30d" | "90d" = "30d", limit = 10) =>
        request<{ metric: string; range: string; items: Array<{ user: { id: string; email: string; full_name: string; role: string }; value: number }> }>(
          `/admin/analytics/top-users?metric=${metric}&range=${range}&limit=${limit}`,
        ),
      healthDetail: () => request<AdminHealthDetail>("/admin/system/health-detail"),
    },
    plans: {
      list: () => request<{ items: PlanRow[] }>("/admin/plans"),
      create: (payload: Record<string, unknown>) => request<{ plan: PlanRow }>("/admin/plans", { method: "POST", body: payload }),
      update: (id: string, payload: Record<string, unknown>) =>
        request<{ plan: PlanRow }>(`/admin/plans/${id}`, { method: "PATCH", body: payload }),
      remove: (id: string) => request<{ ok: boolean }>(`/admin/plans/${id}`, { method: "DELETE" }),
    },
    featureFlags: {
      list: () => request<{ items: FeatureFlagRow[] }>("/admin/feature-flags"),
      create: (payload: { key: string; name: string; description?: string | null; enabled?: boolean; rollout_pct?: number; allowed_roles?: string[] }) =>
        request<{ flag: FeatureFlagRow }>("/admin/feature-flags", { method: "POST", body: payload }),
      update: (key: string, payload: Partial<{ name: string; description: string | null; enabled: boolean; rollout_pct: number; allowed_roles: string[] }>) =>
        request<{ flag: FeatureFlagRow }>(`/admin/feature-flags/${key}`, { method: "PATCH", body: payload }),
      remove: (key: string) => request<{ ok: boolean }>(`/admin/feature-flags/${key}`, { method: "DELETE" }),
    },
    announcements: {
      list: () => request<{ items: AnnouncementRow[] }>("/admin/announcements"),
      create: (payload: { title: string; body: string; severity?: "info" | "warning" | "critical"; starts_at?: string | null; ends_at?: string | null; target_role?: string | null; is_active?: boolean }) =>
        request<{ announcement: AnnouncementRow }>("/admin/announcements", { method: "POST", body: payload }),
      update: (id: string, payload: Partial<{ title: string; body: string; severity: "info" | "warning" | "critical"; starts_at: string | null; ends_at: string | null; target_role: string | null; is_active: boolean }>) =>
        request<{ announcement: AnnouncementRow }>(`/admin/announcements/${id}`, { method: "PATCH", body: payload }),
      remove: (id: string) => request<{ ok: boolean }>(`/admin/announcements/${id}`, { method: "DELETE" }),
    },
    platform: {
      shares: () => request<AdminListResponse<AdminShareRow>>("/admin/shares"),
      revokeShare: (id: string) => request<{ ok: boolean }>(`/admin/shares/${id}`, { method: "DELETE" }),
      decks: () => request<AdminListResponse<AdminDeckRow>>("/admin/flashcards/decks"),
      deleteDeck: (id: string) => request<{ ok: boolean }>(`/admin/flashcards/decks/${id}`, { method: "DELETE" }),
      workspaces: () => request<AdminListResponse<AdminWorkspaceRow>>("/admin/workspaces"),
      updateWorkspace: (id: string, payload: { name?: string; is_suspended?: boolean }) =>
        request<{ workspace: AdminWorkspaceRow }>(`/admin/workspaces/${id}`, { method: "PATCH", body: payload }),
      deleteWorkspace: (id: string) => request<{ ok: boolean }>(`/admin/workspaces/${id}`, { method: "DELETE" }),
    },
  },
};

export async function fetchPublicShare(token: string, password?: string): Promise<PublicShareResponse> {
  const qs = password ? `?password=${encodeURIComponent(password)}` : "";
  const res = await fetch(`${API_BASE}/share/${encodeURIComponent(token)}${qs}`, { cache: "no-store" });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as PublicShareResponse;
}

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

export type AccentName = "blue" | "indigo" | "violet" | "teal" | "orange" | "pink";
export type ThemeMode = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";
export type ResponseStyle = "concise" | "balanced" | "detailed";
export type ScopeMode = "selected" | "collection" | "all";

export interface Preferences {
  theme: ThemeMode;
  accent: AccentName;
  density: Density;
  response_style: ResponseStyle;
  strict_grounding: boolean;
  citation_count: number;
  reduce_motion: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  accent: "blue",
  density: "comfortable",
  response_style: "balanced",
  strict_grounding: true,
  citation_count: 6,
  reduce_motion: false,
};

export type Role = "user" | "moderator" | "admin" | "super_admin";
export type UserStatus = "active" | "suspended" | "pending_verification" | "deleted";
export type PlanTier = "free" | "pro" | "enterprise";

export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  email_verified: boolean;
  preferences: Preferences;
  storage_quota_bytes: number;
  storage_used_bytes?: number;
  role: Role;
  status: UserStatus;
  plan_tier: PlanTier;
  daily_chat_limit: number | null;
  daily_quiz_limit: number | null;
  max_file_mb_override: number | null;
  force_password_reset: boolean;
  last_login_at: string | null;
  last_active_at: string | null;
  created_at: string | null;
}

export type DocumentStatus = "queued" | "parsing" | "ocr" | "indexing" | "ready" | "failed";
export type UploadErrorCode =
  | "INVALID_PDF"
  | "INVALID_TYPE"
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "PAGE_LIMIT"
  | "QUOTA_EXCEEDED"
  | "PASSWORD_REQUIRED"
  | "STORAGE_ERROR";

export interface DocumentOut {
  id: string;
  title: string;
  original_name: string;
  collection_id: string | null;
  collection_name: string | null;
  size_bytes: number;
  page_count: number | null;
  is_scanned: boolean;
  ocr_pages: number;
  requires_password: boolean;
  status: DocumentStatus;
  progress_pct: number;
  stage_message: string | null;
  error_message: string | null;
  tags: string[];
  chunk_count: number;
  embedding_model: string | null;
  version: number;
  parent_document_id: string | null;
  is_latest: boolean;
  summary_text: string | null;
  insights_json: {
    key_numbers?: string[];
    dates?: string[];
    entities?: string[];
  };
  starter_questions: string[];
  workspace_id: string | null;
  file_url: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface DocumentListResponse {
  items: DocumentOut[];
  total: number;
  limit: number;
  offset: number;
}

export interface UploadItemResult {
  filename: string;
  document: DocumentOut | null;
  duplicate: boolean;
  error: string | null;
  error_code: UploadErrorCode | null;
}

export interface UploadResponse {
  items: UploadItemResult[];
  uploaded: number;
  duplicates: number;
  failed: number;
}

export interface CollectionOut {
  id: string;
  name: string;
  color: string;
  icon: string;
  document_count: number;
  ready_count: number;
  page_count: number;
  created_at: string | null;
}

export interface DocPreview {
  id: string;
  title: string;
  original_name: string;
  status: DocumentStatus;
  page_count: number | null;
  collection_id: string | null;
}

export interface ConversationCard {
  id: string;
  title: string;
  scope_mode: ScopeMode;
  collection_id: string | null;
  collection_name: string | null;
  is_pinned: boolean;
  is_archived: boolean;
  last_msg_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  message_count: number;
  doc_count: number;
  last_message_preview: string | null;
  documents?: DocPreview[];
}

export interface ConversationListResponse {
  items: ConversationCard[];
  total: number;
  limit: number;
  offset: number;
}

export interface Citation {
  id?: string;
  num: number;
  citation_num?: number;
  chunk_id?: string;
  document_id: string | null;
  document_name: string;
  page: number;
  page_number?: number;
  section: string | null;
  snippet: string;
  score?: number;
  source_available?: boolean;
  bbox_json?: { page_width?: number; page_height?: number; bbox?: number[]; boxes?: number[][]; rects?: number[][]; [key: string]: unknown } | null;
}

export type MessageRole = "user" | "assistant" | "system";

export interface Message {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  model_name: string | null;
  prompt_tokens: number;
  output_tokens: number;
  latency_ms: number | null;
  feedback: 1 | -1 | null;
  low_confidence: boolean;
  suggested_followups: string[];
  grounding?: GroundingInfo | null;
  created_at: string | null;
  citations: Citation[];
  saved_note_id: string | null;
  /** Client-only flag for optimistic messages that have not been persisted yet. */
  pending?: boolean;
}

export interface ConversationDetail {
  conversation: ConversationCard;
  collection: CollectionOut | null;
  documents: DocumentOut[];
  linked_document_ids: string[];
  messages: Message[];
}

export interface SavedNote {
  id: string;
  message_id: string | null;
  conversation_id: string | null;
  title: string;
  content: string;
  citations: Citation[];
  tags: string[];
  folder: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface GroundingInfo {
  dense_score: number;
  keyword_score: number;
  coverage: number;
  keyword_hit: boolean;
  sufficient_evidence: boolean;
  evidence_confidence: number;
  sources_considered: number;
  refusal: boolean;
}

export interface SavedListResponse {
  items: SavedNote[];
  total: number;
  limit: number;
  offset: number;
  tags: string[];
}

export interface DashboardSummary {
  kpis: {
    documents_total: number;
    documents_ready: number;
    documents_processing: number;
    documents_failed: number;
    pages_indexed: number;
    chunks_total: number;
    conversations_total: number;
    saved_total: number;
    storage_used_bytes: number;
    storage_quota_bytes: number;
    ocr_documents: number;
  };
  recent_documents: DocumentOut[];
  processing_documents: DocumentOut[];
  recent_conversations: ConversationCard[];
  collections: CollectionOut[];
  onboarding: {
    has_documents: boolean;
    has_ready_documents: boolean;
    has_collections: boolean;
    has_conversations: boolean;
  };
}

export interface UserSessionOut {
  id: string;
  device_label: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string | null;
  last_used_at: string | null;
  expires_at: string | null;
  is_current: boolean;
}

export interface AuthProviders {
  google: boolean;
  apple: boolean;
  demo: boolean;
}

export interface HealthOut {
  status: string;
  version: string;
  environment: string;
  database: string;
  storage: string;
  ai_mode: "local" | "provider";
  llm_model: string | null;
  embedding_mode: "local" | "provider";
  embedding_model: string;
  ocr_enabled: boolean;
  demo_enabled?: boolean;
}

/** SSE payloads from POST /conversations/{id}/messages and /regenerate. */
export interface SourceChunk {
  num: number;
  chunk_id: string;
  document_id: string;
  document_name: string;
  document_title: string;
  page: number;
  section: string | null;
  snippet: string;
  score: number;
}

export interface SourcesEvent {
  sources: SourceChunk[];
  low_confidence: boolean;
  mode?: string;
}

export interface DoneEvent {
  message_id: string;
  conversation_id: string;
  title?: string;
  suggested_followups: string[];
  usage?: { prompt_tokens: number; output_tokens: number };
  model_name?: string;
  low_confidence?: boolean;
  grounding?: GroundingInfo | null;
}

export interface StreamErrorEvent {
  code: string;
  message: string;
}

export interface StreamState {
  content: string;
  sources: SourceChunk[];
  lowConfidence: boolean;
  mode: string | null;
  modelName: string | null;
  error: StreamErrorEvent | null;
  status: "waiting" | "streaming" | "finalizing";
}

/* ------------------------------------------------------------------ quiz */

export type QuizDifficultySetting = "easy" | "medium" | "hard" | "mixed";
export type QuizQuestionKind = "mcq" | "true_false" | "short_answer";
export type QuizQuestionTypeSetting = QuizQuestionKind | "mixed";
export type QuizSourceScope = "single_pdf" | "all_pdfs" | "collection";
export type QuizDifficulty = "easy" | "medium" | "hard";

export interface QuizConfig {
  question_count: number;
  difficulty: QuizDifficultySetting;
  question_type: QuizQuestionTypeSetting;
  include_timer: boolean;
  source_scope: QuizSourceScope;
  selected_pdf_ids: string[];
  collection_id?: string | null;
}

/** Question view sent to the client while a quiz is in progress (no answers). */
export interface QuizQuestionPublic {
  id: string;
  question: string;
  question_type: QuizQuestionKind;
  difficulty: QuizDifficulty;
  options: Record<string, string>;
}

export interface QuizQuestionResult {
  id: string;
  question: string;
  question_type: QuizQuestionKind;
  difficulty: QuizDifficulty;
  options: Record<string, string>;
  selected_answer: string | null;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
  source_page: number | null;
  source_document: string | null;
  source_section: string | null;
}

export interface QuizTopicStat {
  topic: string;
  correct: number;
  total: number;
}

export interface QuizResult {
  attempt_id: string;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  time_taken_seconds: number;
  questions_details: QuizQuestionResult[];
  topic_breakdown: QuizTopicStat[];
}

export interface QuizAttemptOut {
  quiz_id: string;
  config: QuizConfig;
  questions: QuizQuestionPublic[];
  total_questions: number;
  estimated_time_minutes: number;
  status: "in_progress" | "completed";
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
  deadline_at?: string | null;
  saved_answers?: Record<string, string>;
  result: QuizResult | null;
}

export interface QuizHistoryItem {
  id: string;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  status: string;
  question_count: number;
  source_titles: string[];
  started_at: string | null;
  completed_at: string | null;
  time_taken_seconds: number | null;
}

export interface QuizHistoryResponse {
  items: QuizHistoryItem[];
  total: number;
}

export interface QuizStats {
  quizzes_taken: number;
  average_score: number;
  best_score: number;
  questions_answered: number;
  correct_answers: number;
}

/* ------------------------------------------------------------------ Admin */

export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface ImpersonationInfo {
  impersonator_id: string;
  impersonator_email: string | null;
  impersonator_name: string | null;
}

export interface AdminUserRow extends User {
  storage_used_bytes: number;
  documents_count: number;
  storage_usage_pct: number;
  suspended_reason: string | null;
  suspended_at: string | null;
  deleted_at: string | null;
}

export interface AdminUserUsage {
  documents: number;
  pages: number;
  chunks: number;
  storage_used_bytes: number;
  storage_quota_bytes: number;
  storage_usage_pct: number;
  collections: number;
  conversations: number;
  messages: number;
  saved_notes: number;
  quizzes_total: number;
  quizzes_completed: number;
  avg_quiz_score: number;
  active_sessions: number;
}

export interface AuditLogOut {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  before_json: Record<string, unknown> | null;
  after_json: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string | null;
}

export interface AdminUserDetail {
  user: AdminUserRow;
  usage: AdminUserUsage;
  recent_audit_logs: AuditLogOut[];
}

export interface AdminUserListResponse extends PaginationMeta {
  items: AdminUserRow[];
}

export interface AdminOverview {
  users: {
    total: number;
    active: number;
    suspended: number;
    deleted: number;
    new_7d: number;
    new_30d: number;
  };
  documents: {
    total: number;
    ready: number;
    by_status: Record<string, number>;
    scanned: number;
    ocr_pages: number;
    pages: number;
    chunks: number;
  };
  storage: {
    used_bytes: number;
    quota_bytes: number;
    usage_pct: number;
  };
  content: {
    conversations: number;
    messages: number;
    saved_notes: number;
    collections: number;
  };
  ai: {
    avg_latency_ms: number | null;
    prompt_tokens: number;
    output_tokens: number;
    tokens_total: number;
    thumbs_up: number;
    thumbs_down: number;
    thumbs_up_ratio: number | null;
    quizzes_total: number;
    quizzes_completed: number;
    avg_quiz_score: number;
  };
  sessions: {
    active: number;
  };
  system: {
    status: string;
    database: string;
    storage: string;
    ai_mode: string;
    embedding_mode: string;
    llm_model: string | null;
    embedding_model: string;
  };
}

export interface AdminSessionRow {
  id: string;
  user_id: string;
  user_email: string;
  user_full_name: string;
  user_role: Role;
  device_label: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string | null;
  last_used_at: string | null;
  expires_at: string | null;
}

export interface AdminSessionListResponse extends PaginationMeta {
  items: AdminSessionRow[];
}

export interface AuditLogListResponse extends PaginationMeta {
  items: AuditLogOut[];
}

export interface PublicConfig {
  maintenance_mode: boolean;
  signup_open: boolean;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    severity: "info" | "warning" | "critical";
  }>;
  feature_flags: Record<string, boolean>;
}

/* ------------------------------------------------------------------ Platform features */

export interface CompareDocument {
  id: string;
  title: string;
  original_name: string;
  page_count: number | null;
}

export interface CompareCell {
  document_id: string;
  found: boolean;
  text: string;
  citation: Citation | null;
}

export interface CompareRow {
  criterion: string;
  cells: CompareCell[];
}

export interface CompareMatrix {
  documents: CompareDocument[];
  criteria: string[];
  rows: CompareRow[];
  generated_at: string | null;
}

export interface SearchResultItem {
  kind: "doc" | "chat" | "note" | "quiz";
  id: string;
  title: string;
  subtitle: string;
  snippet: string;
  document_id?: string;
  page_number?: number;
  conversation_id?: string;
  message_id?: string;
  note_id?: string;
  quiz_id?: string;
  created_at: string | null;
  jump_url: string;
}

export interface SearchResponse {
  query: string;
  scope: string;
  items: SearchResultItem[];
  total: number;
}

export interface PromptTemplate {
  id?: string;
  slug: string;
  title: string;
  category: string;
  body: string;
  builtin?: boolean;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  description: string | null;
  document_id: string | null;
  card_count: number;
  due_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface Flashcard {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  document_id: string | null;
  page_number: number | null;
  snippet: string | null;
  interval_days: number;
  ease_factor: number;
  repetitions: number;
  next_review_at: string | null;
  last_reviewed_at: string | null;
  due: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface FlashcardStats {
  total_cards: number;
  due_cards: number;
  reviewed_today: number;
  reviews_this_week: number;
  mature_cards: number;
  average_ease: number;
}

export interface StudyAnalytics {
  quizzes_taken: number;
  trendline: Array<{
    id: string;
    title: string;
    percentage: number;
    score: number;
    total: number;
    completed_at: string | null;
  }>;
  topic_mastery: Array<{ topic: string; correct: number; total: number; accuracy: number }>;
  weekly_streak_days: number;
}

export interface ShareLinkOut {
  id: string;
  resource_type: "conversation" | "saved_note" | "quiz" | "document" | "collection";
  resource_id: string | null;
  has_password: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  created_at: string | null;
  active: boolean;
  token?: string;
  url?: string;
}

export interface PublicShareResponse {
  resource: {
    type: string;
    [key: string]: unknown;
  };
  view_count: number;
  expires_at: string | null;
  shared_at: string | null;
}

export interface WorkspaceOut {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  storage_quota_bytes: number;
  is_suspended: boolean;
  role: string;
  member_count: number;
  document_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface WorkspaceMember {
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string | null;
}

export interface WorkspaceInvite {
  id: string;
  workspace_id: string;
  email: string;
  role: string;
  expires_at: string | null;
  accepted_at: string | null;
  created_at: string | null;
  pending: boolean;
  workspace_name?: string;
}

export interface WorkspaceDetail {
  workspace: WorkspaceOut;
  members: WorkspaceMember[];
  invites: WorkspaceInvite[];
  documents: Array<{ id: string; title: string; status: string; page_count: number | null; owner_id: string; created_at: string | null }>;
}

export interface ApiKeyOut {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
  active: boolean;
}

export interface WebhookOut {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface WebhookDeliveryOut {
  id: string;
  event: string;
  status_code: number | null;
  response_excerpt: string | null;
  attempts: number;
  success: boolean;
  payload: unknown;
  created_at: string | null;
}

export interface MfaStatus {
  enabled: boolean;
  pending_setup: boolean;
  required: boolean;
  remaining_recovery_codes: number;
}

/* ------------------------------------------------------------------ Admin extended */

export interface AdminDocumentRow extends DocumentOut {
  owner: { id: string; email: string; full_name: string; role: string } | null;
  owner_id: string;
}

export interface AdminListResponse<T> extends PaginationMeta {
  items: T[];
}

export interface AdminJobRow {
  id: string;
  document_id: string;
  document_title: string | null;
  document_original_name: string | null;
  document_status: string | null;
  owner: { id: string; email: string; full_name: string } | null;
  owner_id: string;
  stage: string;
  status: string;
  attempts: number;
  progress_pct: number;
  error_log: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string | null;
  duration_ms: number | null;
}

export interface SystemSettingRow {
  key: string;
  value: unknown;
  masked_value?: string | null;
  is_secret: boolean;
  category: string;
  updated_by: string | null;
  updated_at: string | null;
  source?: string;
}

export interface PlanRow {
  id: string;
  slug: string;
  name: string;
  storage_quota_bytes: number;
  max_file_mb: number;
  max_pages: number;
  daily_chat_limit: number;
  daily_quiz_limit: number;
  features_json: Record<string, unknown>;
  is_active: boolean;
  sort_order: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface FeatureFlagRow {
  key: string;
  name: string;
  description: string | null;
  enabled: boolean;
  rollout_pct: number;
  allowed_roles: string[];
  updated_by: string | null;
  updated_at: string | null;
}

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "critical";
  starts_at: string | null;
  ends_at: string | null;
  target_role: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string | null;
}

export interface AdminPromptTemplateRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  body: string;
  is_global: boolean;
  is_active: boolean;
  updated_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface RagPlaygroundResponse {
  query: string;
  sufficient_evidence: boolean;
  refusal: boolean;
  best_dense: number;
  best_keyword: number;
  best_coverage: number;
  keyword_hit: boolean;
  terms: string[];
  refusal_decision: "answer" | "refuse";
  results: Array<{
    chunk_id: string;
    document_id: string;
    document_name: string;
    page: number;
    section: string | null;
    snippet: string;
    dense_score: number;
    keyword_score: number;
    rrf_score: number;
    coverage: number;
    score: number;
    rerank_score: number | null;
  }>;
}

export interface AdminHealthDetail {
  db: { engine: string; size_bytes: number; counts: Record<string, number> };
  embeddings: { active_model: string; mode: string; stale_chunks: number; stale_documents: number; needs_reindex: boolean };
  storage: { backend: string; healthy: boolean; info: string; used_bytes: number; quota_bytes: number; file_count: number };
  system: { version: string; environment: string; llm_enabled: boolean; embedding_mode: string; ocr_enabled: boolean };
  diagnostics: Record<string, unknown>;
}

export interface AdminShareRow {
  id: string;
  resource_type: string;
  resource_id: string | null;
  owner: { id: string; email: string; full_name: string };
  has_password: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  created_at: string | null;
  active: boolean;
}

export interface AdminDeckRow {
  id: string;
  title: string;
  description: string | null;
  document_id: string | null;
  owner: { id: string; email: string; full_name: string };
  card_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface AdminWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  is_suspended: boolean;
  member_count: number;
  document_count: number;
  pending_invites: number;
  created_at: string | null;
  updated_at: string | null;
}

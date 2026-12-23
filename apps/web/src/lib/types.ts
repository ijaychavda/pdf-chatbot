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

export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  email_verified: boolean;
  preferences: Preferences;
  storage_quota_bytes: number;
  storage_used_bytes?: number;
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
  created_at: string | null;
  updated_at: string | null;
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

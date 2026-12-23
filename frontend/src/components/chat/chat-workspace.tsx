"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlignLeft,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ChevronLeft,
  CircleAlert,
  FileDown,
  FileText,
  FolderInput,
  GitCompareArrows,
  Loader2,
  MessageSquareText,
  PanelLeftOpen,
  Paperclip,
  PencilLine,
  Pin,
  PinOff,
  Quote,
  RefreshCw,
  SearchCheck,
  Share2,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { api, ApiError, streamChat, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type {
  PromptTemplate,
  Citation,
  ConversationDetail,
  DoneEvent,
  Message,
  SourceChunk,
  StreamErrorEvent,
} from "@/lib/types";
import { useIsMobile } from "@/hooks/use-media-query";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { ActionMenu, type MenuItemDef } from "@/components/ui/menu";
import { SegmentedControl } from "@/components/ui/segmented";
import { ConfirmDialog, PromptDialog } from "@/components/ui/sheet";
import { PdfViewer, type PdfHighlight, type ViewerDocument } from "@/components/pdf/pdf-viewer";
import { HistoryRail } from "@/components/chat/history-rail";
import { MessageItem } from "@/components/chat/message-item";
import { Composer } from "@/components/chat/composer";
import { SourceChipBar } from "@/components/chat/source-chip-bar";
import { ScopePickerSheet, type ScopeSelection } from "@/components/chat/document-picker-sheet";
import { CitationHoverCard, citationNum, citationPage } from "@/components/chat/citation-pill";
import { CitationSheet } from "@/components/chat/citation-sheet";

const RAIL_KEY = "pdfchat:chat-history-collapsed";
const SPLIT_KEY = "pdfchat:chat-split";
const PDF_OPEN_KEY = "pdfchat:chat-pdf-open";
const MIN_SPLIT = 28;
const MAX_SPLIT = 68;
const DEFAULT_SPLIT = 46;

const EMPTY_PROMPTS = [
  {
    icon: AlignLeft,
    title: "Summarize key points",
    text: "Summarize the key points across these PDFs with page citations.",
  },
  {
    icon: GitCompareArrows,
    title: "Compare documents",
    text: "Compare the main findings, agreements, and differences across these PDFs.",
  },
  {
    icon: Quote,
    title: "Cite exact quotes",
    text: "Give me exact quotes from these PDFs that capture the most important points.",
  },
  {
    icon: SearchCheck,
    title: "Find specific figures",
    text: "List the key figures, metrics, or dates in these PDFs and where they appear.",
  },
] as const;

const QUICK_PILLS = [
  { label: "Summarize", prompt: "Summarize the key points across these PDFs with page citations." },
  { label: "Compare", prompt: "Compare the main findings, agreements, and differences across these PDFs." },
  { label: "Cite exact quotes", prompt: "Give me exact quotes from these PDFs that capture the most important points." },
  { label: "Key figures", prompt: "List the key figures, metrics, or dates in these PDFs and where they appear." },
] as const;

function chunkToCitation(chunk: SourceChunk): Citation {
  return {
    num: chunk.num,
    chunk_id: chunk.chunk_id,
    document_id: chunk.document_id,
    document_name: chunk.document_name || chunk.document_title || "Document",
    page: chunk.page,
    section: chunk.section,
    snippet: chunk.snippet,
    score: chunk.score,
  };
}

function makePendingAssistant(conversationId: string, id: string, createdAt: string): Message {
  return {
    id,
    conversation_id: conversationId,
    role: "assistant",
    content: "",
    model_name: null,
    prompt_tokens: 0,
    output_tokens: 0,
    latency_ms: null,
    feedback: null,
    low_confidence: false,
    suggested_followups: [],
    created_at: createdAt,
    citations: [],
    saved_note_id: null,
    pending: true,
  };
}

function clampSplit(value: number): number {
  return Math.max(MIN_SPLIT, Math.min(MAX_SPLIT, Math.round(value * 10) / 10));
}

type StreamPhase = "waiting" | "streaming" | "finalizing" | null;

interface ChatWorkspaceProps {
  conversationId: string;
}

export function ChatWorkspace({ conversationId }: ChatWorkspaceProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { dataVersion, bumpDataVersion, uploadFiles } = useUpload();
  const isMobile = useIsMobile();

  /* ------------------------------------------------------------ data state */
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);

  /* ------------------------------------------------------------ stream state */
  const [input, setInput] = useState("");
  const [focusSignal, setFocusSignal] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [phase, setPhase] = useState<StreamPhase>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<StreamErrorEvent | null>(null);
  const [finalError, setFinalError] = useState<StreamErrorEvent | null>(null);
  const [sendError, setSendError] = useState<StreamErrorEvent | null>(null);
  const [prompts, setPrompts] = useState<PromptTemplate[]>([]);
  const [savedBusyId, setSavedBusyId] = useState<string | null>(null);
  const [expanding, setExpanding] = useState(false);
  const [exporting, setExporting] = useState<"md" | "txt" | "pdf" | null>(null);

  /* ------------------------------------------------------------ ui state */
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [pdfPaneOpen, setPdfPaneOpen] = useState(true);
  const [split, setSplit] = useState(DEFAULT_SPLIT);
  const [mobileTab, setMobileTab] = useState<"chat" | "pdf">("chat");
  const [activePdfId, setActivePdfId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<PdfHighlight | null>(null);
  const [activeCitationNum, setActiveCitationNum] = useState<number | null>(null);
  const [citationSheet, setCitationSheet] = useState<Citation | null>(null);
  const [hover, setHover] = useState<{ citation: Citation; rect: DOMRect } | null>(null);
  const [scopeSheetOpen, setScopeSheetOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);

  /* ------------------------------------------------------------ refs */
  const unmountedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const loadSeqRef = useRef(0);
  const pendingSeqRef = useRef(0);
  const pendingIdRef = useRef<string | null>(null);
  const highlightSeqRef = useRef(0);
  const splitRef = useRef<HTMLDivElement>(null);
  const splitLiveRef = useRef(DEFAULT_SPLIT);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const forceScrollRef = useRef(false);
  const hoverShowTimer = useRef<number | null>(null);
  const hoverHideTimer = useRef<number | null>(null);
  const suppressHoverUntilRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const runStreamRef = useRef<(opts: { mode: "send" | "regenerate"; content?: string }) => Promise<void>>(
    async () => {},
  );
  const lastDataVersionRef = useRef(dataVersion);

  const conv = detail?.conversation ?? null;

  useEffect(() => {
    let cancelled = false;
    api.prompts
      .list()
      .then((res) => {
        if (!cancelled) setPrompts(res.items);
      })
      .catch(() => {
        // Slash commands are optional; chat remains fully usable if they fail to load.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ------------------------------------------------------------ derived */
  const viewerDocs = useMemo<ViewerDocument[]>(() => {
    const list: ViewerDocument[] = [];
    const seen = new Set<string>();
    if (detail) {
      for (const doc of detail.documents) {
        if (seen.has(doc.id)) continue;
        seen.add(doc.id);
        list.push({ id: doc.id, title: doc.title });
      }
    }
    for (const message of messages) {
      for (const citation of message.citations || []) {
        if (citation.source_available === false || !citation.document_id) continue;
        if (seen.has(citation.document_id)) continue;
        seen.add(citation.document_id);
        list.push({ id: citation.document_id, title: citation.document_name || "Document" });
      }
    }
    return list;
  }, [detail, messages]);

  const effectiveActiveDocId = viewerDocs.some((doc) => doc.id === activePdfId)
    ? activePdfId
    : (viewerDocs[0]?.id ?? null);

  const hasReadyDocs = (detail?.documents.length ?? 0) > 0;
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const awaitingAnswer = !streaming && Boolean(lastMessage && lastMessage.role === "user");
  const canRegenerate = !streaming && !expanding && hasReadyDocs && messages.some((m) => m.role === "user");

  /* ------------------------------------------------------------ hover card helpers */
  const clearHoverTimers = useCallback(() => {
    if (hoverShowTimer.current) {
      window.clearTimeout(hoverShowTimer.current);
      hoverShowTimer.current = null;
    }
    if (hoverHideTimer.current) {
      window.clearTimeout(hoverHideTimer.current);
      hoverHideTimer.current = null;
    }
  }, []);

  const clearHover = useCallback(() => {
    clearHoverTimers();
    setHover(null);
  }, [clearHoverTimers]);

  /* ------------------------------------------------------------ scroll helpers */
  const scrollToLatest = useCallback((smooth = true) => {
    const node = scrollRef.current;
    if (!node) return;
    nearBottomRef.current = true;
    setShowJump(false);
    node.scrollTo({ top: node.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const handleThreadScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
    nearBottomRef.current = distance < 140;
    setShowJump(distance > 260 && node.scrollHeight > node.clientHeight + 40);
  }, []);

  /* ------------------------------------------------------------ detail helpers */
  const applyDetail = useCallback((fresh: ConversationDetail, opts: { scrollToBottom?: boolean } = {}) => {
    setDetail(fresh);
    setMessages(fresh.messages);
    if (opts.scrollToBottom) {
      nearBottomRef.current = true;
      forceScrollRef.current = true;
    }
  }, []);

  const loadDetail = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const fresh = await api.conversations.get(conversationId);
      if (seq !== loadSeqRef.current || unmountedRef.current) return;
      applyDetail(fresh, { scrollToBottom: true });
      setLoaded(true);
    } catch (err) {
      if (seq !== loadSeqRef.current || unmountedRef.current) return;
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(errorMessage(err));
      }
    } finally {
      if (seq === loadSeqRef.current && !unmountedRef.current) setLoading(false);
    }
  }, [conversationId, applyDetail]);

  /* ------------------------------------------------------------ recovery helpers */
  const recoverAfterAbort = async (mode: "send" | "regenerate", text: string) => {
    let fresh: ConversationDetail | null = null;
    try {
      fresh = await api.conversations.get(conversationId);
    } catch {
      fresh = null;
    }
    if (unmountedRef.current) return;
    if (fresh) {
      applyDetail(fresh);
      const list = fresh.messages;
      const last = list[list.length - 1];
      const persisted = Boolean(last && last.role === "user" && last.content.trim() === text);
      if (mode === "send" && !persisted) {
        // Stopped before the question reached the thread — hand it back to the composer.
        setInput((prev) => (prev.trim() ? prev : text));
      }
    } else {
      // Server unreachable: keep whatever was streamed so nothing is lost visually.
      setMessages((prev) => prev.map((m) => (m.pending ? { ...m, pending: false } : m)));
    }
  };

  const recoverFromFailure = async (reason: StreamErrorEvent, mode: "send" | "regenerate", text: string) => {
    let fresh: ConversationDetail | null = null;
    try {
      fresh = await api.conversations.get(conversationId);
    } catch {
      fresh = null;
    }
    if (unmountedRef.current) return;
    if (fresh) {
      applyDetail(fresh);
      const list = fresh.messages;
      const last = list[list.length - 1];
      const persisted = Boolean(last && last.role === "user" && last.content.trim() === text);
      if (mode === "send" && !persisted) {
        // The question never reached the thread (rate limit, empty scope, network) — put it back for editing.
        setInput((prev) => (prev.trim() ? prev : text));
      }
    } else {
      setMessages((prev) => prev.map((m) => (m.pending ? { ...m, pending: false } : m)));
    }
    setSendError(reason);
    toast.error("Couldn't finish that answer", reason.message);
  };

  /* ------------------------------------------------------------ streaming */
  const runStream = async (opts: { mode: "send" | "regenerate"; content?: string }) => {
    if (streamingRef.current || unmountedRef.current) return;
    const text = (opts.content ?? "").trim();
    if (opts.mode === "send" && !text) return;

    const controller = new AbortController();
    abortRef.current = controller;
    streamingRef.current = true;
    setStreaming(true);
    setSendError(null);
    setFinalError(null);
    setLiveError(null);
    setActiveCitationNum(null);
    setPhase("waiting");
    clearHover();

    const suffix = ++pendingSeqRef.current;
    const pending = `pending-assistant-${suffix}`;
    pendingIdRef.current = pending;
    setPendingId(pending);
    const startedAt = new Date().toISOString();

    if (opts.mode === "send") {
      const optimisticUser: Message = {
        id: `pending-user-${suffix}`,
        conversation_id: conversationId,
        role: "user",
        content: text,
        model_name: null,
        prompt_tokens: 0,
        output_tokens: 0,
        latency_ms: null,
        feedback: null,
        low_confidence: false,
        suggested_followups: [],
        created_at: startedAt,
        citations: [],
        saved_note_id: null,
        pending: true,
      };
      const assistant = makePendingAssistant(conversationId, pending, startedAt);
      setMessages((prev) => [...prev, optimisticUser, assistant]);
      setInput("");
    } else {
      const assistant = makePendingAssistant(conversationId, pending, startedAt);
      setMessages((prev) => {
        const next = prev.filter((m) => !m.pending);
        if (next.length > 0 && next[next.length - 1].role === "assistant") next.pop();
        next.push(assistant);
        return next;
      });
    }
    nearBottomRef.current = true;
    forceScrollRef.current = true;
    setShowJump(false);

    let accumulated = "";
    let gotDone = false;
    let streamErr: StreamErrorEvent | null = null;
    let donePayload: DoneEvent | null = null;

    const patchPending = (patch: Partial<Message>) => {
      if (unmountedRef.current) return;
      setMessages((prev) => prev.map((m) => (m.id === pending ? { ...m, ...patch } : m)));
    };

    try {
      await streamChat(conversationId, {
        content: opts.mode === "send" ? text : undefined,
        regenerate: opts.mode === "regenerate",
        signal: controller.signal,
        callbacks: {
          onSources: (data) => {
            const citations = (data.sources || []).map(chunkToCitation);
            patchPending({ citations, low_confidence: Boolean(data.low_confidence) });
          },
          onToken: (piece) => {
            accumulated += piece;
            if (!unmountedRef.current) setPhase("streaming");
            patchPending({ content: accumulated });
          },
          onReplace: (content) => {
            accumulated = content;
            patchPending({ content: accumulated });
          },
          onError: (data) => {
            streamErr = data;
            if (!unmountedRef.current) setLiveError(data);
          },
          onDone: (data) => {
            gotDone = true;
            donePayload = data;
            if (!unmountedRef.current) setPhase("finalizing");
            patchPending({
              content: accumulated,
              model_name: data.model_name ?? null,
              suggested_followups: data.suggested_followups || [],
              low_confidence: Boolean(data.low_confidence),
              grounding: data.grounding ?? null,
            });
          },
        },
      });

      if (unmountedRef.current) return;

      if (gotDone && donePayload) {
        const done = donePayload as DoneEvent;
        let fresh: ConversationDetail | null = null;
        try {
          fresh = await api.conversations.get(conversationId);
        } catch {
          fresh = null;
        }
        if (unmountedRef.current) return;

        if (fresh) {
          applyDetail(fresh);
        } else {
          // Server refresh failed — finalize locally so the answer stays on screen.
          setMessages((prev) =>
            prev
              .filter((m) => !m.id.startsWith("pending-user-"))
              .map((m) =>
                m.id === pending
                  ? {
                      ...m,
                      id: done.message_id,
                      pending: false,
                      content: accumulated || m.content,
                      model_name: done.model_name ?? m.model_name,
                      suggested_followups: done.suggested_followups || [],
                      low_confidence: Boolean(done.low_confidence),
                      grounding: done.grounding ?? null,
                      created_at: new Date().toISOString(),
                    }
                  : m,
              ),
          );
          if (done.title) {
            setDetail((prev) =>
              prev ? { ...prev, conversation: { ...prev.conversation, title: done.title || prev.conversation.title } } : prev,
            );
          }
        }
        if (streamErr) setFinalError(streamErr);
        nearBottomRef.current = true;
        forceScrollRef.current = true;
        setHistoryKey((k) => k + 1);
        return;
      }

      const reason: StreamErrorEvent =
        streamErr || { code: "STREAM_INCOMPLETE", message: "The connection closed before the answer finished." };
      await recoverFromFailure(reason, opts.mode, text);
    } catch (err) {
      if (unmountedRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") {
        await recoverAfterAbort(opts.mode, text);
      } else {
        const reason: StreamErrorEvent = streamErr || { code: "STREAM_FAILED", message: errorMessage(err) };
        await recoverFromFailure(reason, opts.mode, text);
      }
    } finally {
      if (!unmountedRef.current) {
        if (abortRef.current === controller) abortRef.current = null;
        streamingRef.current = false;
        pendingIdRef.current = null;
        setStreaming(false);
        setPendingId(null);
        setPhase(null);
        setLiveError(null);
      } else {
        streamingRef.current = false;
      }
    }
  };

  useEffect(() => {
    runStreamRef.current = runStream;
  });

  /* ------------------------------------------------------------ actions */
  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleRegenerate = () => {
    if (streamingRef.current) return;
    void runStreamRef.current({ mode: "regenerate" });
  };

  const jumpToCitation = (citation: Citation) => {
    if (!citation.document_id || citation.source_available === false) {
      toast.info("Source unavailable", "The original PDF is no longer in your library.");
      return;
    }
    const docId = citation.document_id;
    highlightSeqRef.current += 1;
    setActivePdfId(docId);
    setHighlight({
      documentId: docId,
      page: citationPage(citation),
      snippet: citation.snippet || "",
      bbox: citation.bbox_json ?? null,
      nonce: highlightSeqRef.current,
    });
    setActiveCitationNum(citationNum(citation));
    setPdfPaneOpen(true);
    try {
      window.localStorage.setItem(PDF_OPEN_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setMobileTab("pdf");
    setCitationSheet(null);
    // Keep the hover preview closed right after a jump, even if the clicked pill is
    // re-created under the resting pointer and fires fresh hover/focus events.
    suppressHoverUntilRef.current = Date.now() + 900;
    clearHover();
  };

  const handleCitationOpen = (citation: Citation | undefined, _anchor: HTMLElement | null) => {
    if (!citation) return;
    if (citation.source_available === false || !citation.document_id) {
      toast.info("Source unavailable", "The original PDF is no longer in your library.");
      return;
    }
    if (isMobile) {
      clearHover();
      setCitationSheet(citation);
      return;
    }
    jumpToCitation(citation);
  };

  const handleCitationHover = (citation: Citation | undefined, anchor: HTMLElement) => {
    if (isMobile || !citation) return;
    if (Date.now() < suppressHoverUntilRef.current) return;
    clearHoverTimers();
    const rect = anchor.getBoundingClientRect();
    hoverShowTimer.current = window.setTimeout(() => {
      setHover({ citation, rect });
    }, 260);
  };

  const handleCitationHoverEnd = () => {
    if (hoverShowTimer.current) {
      window.clearTimeout(hoverShowTimer.current);
      hoverShowTimer.current = null;
    }
    if (hoverHideTimer.current) window.clearTimeout(hoverHideTimer.current);
    hoverHideTimer.current = window.setTimeout(() => setHover(null), 160);
  };

  const handleTooltipEnter = () => {
    if (hoverHideTimer.current) {
      window.clearTimeout(hoverHideTimer.current);
      hoverHideTimer.current = null;
    }
  };

  const handleToggleSave = async (message: Message) => {
    if (!message.id || message.pending || savedBusyId) return;
    setSavedBusyId(message.id);
    try {
      if (message.saved_note_id) {
        await api.saved.remove(message.saved_note_id);
        setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, saved_note_id: null } : m)));
        toast.success("Removed from saved", "The answer is no longer in your notebook.");
      } else {
        const res = await api.saved.create({ message_id: message.id });
        setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, saved_note_id: res.note.id } : m)));
        toast.success(
          res.duplicate ? "Already in saved answers" : "Saved to your notebook",
          res.duplicate ? undefined : "Find it anytime under Saved.",
        );
        if (!res.duplicate) bumpDataVersion();
      }
    } catch (err) {
      toast.error("Couldn't update saved answers", errorMessage(err));
    } finally {
      setSavedBusyId(null);
    }
  };

  const handleFeedback = async (message: Message, value: 1 | -1) => {
    if (!message.id || message.pending) return;
    const previous = message.feedback;
    const next = previous === value ? null : value;
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, feedback: next } : m)));
    try {
      const res = await api.conversations.feedback(message.id, next);
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, feedback: res.feedback } : m)));
    } catch (err) {
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, feedback: previous } : m)));
      toast.error("Couldn't save feedback", errorMessage(err));
    }
  };

  const handleFollowup = (question: string) => {
    if (streamingRef.current) return;
    void runStreamRef.current({ mode: "send", content: question });
  };

  const handleRephrase = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    setInput(lastUser?.content || "");
    setSendError(null);
    setFocusSignal((n) => n + 1);
  };

  const handleExpandScope = async () => {
    if (!detail || streamingRef.current || expanding) return;
    setExpanding(true);
    try {
      const res = await api.conversations.update(conversationId, {
        scope_mode: "all",
        collection_id: null,
        document_ids: [],
      });
      applyDetail(res);
      setHistoryKey((k) => k + 1);
      toast.info("Expanded to all PDFs", "Retrying your question across your whole library…");
      // Let React flush the refreshed scope before regenerating.
      window.setTimeout(() => {
        void runStreamRef.current({ mode: "regenerate" });
      }, 0);
    } catch (err) {
      toast.error("Couldn't expand scope", errorMessage(err));
    } finally {
      setExpanding(false);
    }
  };

  const handleScopeApply = async (selection: ScopeSelection) => {
    const res = await api.conversations.update(conversationId, {
      scope_mode: selection.scope_mode,
      collection_id: selection.scope_mode === "collection" ? selection.collection_id : null,
      document_ids: selection.scope_mode === "selected" ? selection.document_ids : [],
    });
    applyDetail(res);
    setHistoryKey((k) => k + 1);
    toast.success("Sources updated", "Your next question will search the new set of PDFs.");
  };

  const handleTogglePin = async () => {
    if (!conv) return;
    try {
      const res = await api.conversations.update(conversationId, { is_pinned: !conv.is_pinned });
      setDetail((prev) => (prev ? { ...prev, conversation: res.conversation } : prev));
      setHistoryKey((k) => k + 1);
      toast.success(res.conversation.is_pinned ? "Chat pinned" : "Chat unpinned");
    } catch (err) {
      toast.error("Couldn't update chat", errorMessage(err));
    }
  };

  const handleToggleArchive = async () => {
    if (!conv) return;
    const next = !conv.is_archived;
    try {
      const res = await api.conversations.update(conversationId, { is_archived: next });
      setHistoryKey((k) => k + 1);
      bumpDataVersion();
      if (next) {
        toast.success("Chat archived", "Find it anytime under History → Archived.");
        router.push("/history");
      } else {
        setDetail((prev) => (prev ? { ...prev, conversation: res.conversation } : prev));
        toast.success("Chat restored");
      }
    } catch (err) {
      toast.error("Couldn't update chat", errorMessage(err));
    }
  };

  const handleExport = async (format: "md" | "txt" | "pdf") => {
    if (exporting) return;
    setExporting(format);
    try {
      const { blob, filename } = await api.conversations.export(conversationId, format);
      const slug =
        (conv?.title || "conversation")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "conversation";
      triggerBlobDownload(blob, filename || `${slug}.${format}`);
      toast.success(
        `Exported as ${format === "md" ? "Markdown" : format.toUpperCase()}`,
        "Your download has started.",
      );
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  const handleDelete = async () => {
    try {
      await api.conversations.remove(conversationId);
      setDeleteOpen(false);
      bumpDataVersion();
      toast.success("Conversation deleted");
      router.push("/history");
    } catch (err) {
      toast.error("Couldn't delete conversation", errorMessage(err));
    }
  };

  const handleAttachFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || !conv) return;
    const list = Array.from(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
    const collectionId = conv.scope_mode === "collection" ? conv.collection_id : null;
    void uploadFiles(list, { collectionId });
    toast.info(
      "Uploading PDF",
      conv.scope_mode === "selected"
        ? "Once it's ready, use Change to add it to this chat's sources."
        : "It will join this chat's sources as soon as indexing finishes.",
    );
  };

  const handleQuickPrompt = (prompt: string) => {
    if (streaming || !hasReadyDocs) return;
    setInput(prompt);
    setFocusSignal((n) => n + 1);
  };

  /* ------------------------------------------------------------ layout handlers */
  const updateRail = (collapsed: boolean) => {
    setRailCollapsed(collapsed);
    try {
      window.localStorage.setItem(RAIL_KEY, collapsed ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const togglePdfPane = useCallback(() => {
    setPdfPaneOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PDF_OPEN_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const applySplit = (value: number, persist = true) => {
    const clamped = clampSplit(value);
    splitLiveRef.current = clamped;
    setSplit(clamped);
    if (persist) {
      try {
        window.localStorage.setItem(SPLIT_KEY, String(clamped));
      } catch {
        // ignore
      }
    }
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const container = splitRef.current;
    if (!container) return;
    const pointerId = event.pointerId;
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // ignore
    }
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      applySplit(pct, false);
    };
    const finish = () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      try {
        handle.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
      try {
        window.localStorage.setItem(SPLIT_KEY, String(splitLiveRef.current));
      } catch {
        // ignore
      }
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
  };

  const onDividerKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      applySplit(splitLiveRef.current - 2);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      applySplit(splitLiveRef.current + 2);
    } else if (event.key === "Home") {
      event.preventDefault();
      applySplit(DEFAULT_SPLIT);
    }
  };

  /* ------------------------------------------------------------ effects */
  useEffect(() => {
    unmountedRef.current = false;
    void loadDetail();
    return () => {
      unmountedRef.current = true;
      clearHoverTimers();
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDetail]);

  // Restore layout preferences after mount.
  useEffect(() => {
    try {
      const storedSplit = parseFloat(window.localStorage.getItem(SPLIT_KEY) || "");
      if (Number.isFinite(storedSplit)) applySplit(storedSplit, false);
      if (window.localStorage.getItem(RAIL_KEY) === "1") setRailCollapsed(true);
      if (window.localStorage.getItem(PDF_OPEN_KEY) === "0") setPdfPaneOpen(false);
    } catch {
      // ignore storage access errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Consume a pending question handed off from /chat (new chat first submit).
  useEffect(() => {
    if (!loaded) return;
    const key = `pdfchat:pending:${conversationId}`;
    const timer = window.setTimeout(() => {
      let raw: string | null = null;
      try {
        raw = window.sessionStorage.getItem(key);
      } catch {
        raw = null;
      }
      if (!raw) return;
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // ignore
      }
      let content = "";
      try {
        const parsed = JSON.parse(raw) as { content?: string };
        content = (parsed.content || "").trim();
      } catch {
        content = "";
      }
      if (content) void runStreamRef.current({ mode: "send", content });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [loaded, conversationId]);

  // Keep pane visibility in sync with what is available on small screens.
  useEffect(() => {
    if (mobileTab === "pdf" && viewerDocs.length === 0) setMobileTab("chat");
  }, [mobileTab, viewerDocs.length]);

  // Auto-scroll while new content streams in (only when the reader is at the bottom).
  useEffect(() => {
    if (!forceScrollRef.current && !nearBottomRef.current) return;
    const node = scrollRef.current;
    if (!node) return;
    forceScrollRef.current = false;
    node.scrollTop = node.scrollHeight;
  }, [messages, phase, loaded]);

  // Refresh scope documents after uploads finish indexing.
  useEffect(() => {
    if (dataVersion === lastDataVersionRef.current) return;
    lastDataVersionRef.current = dataVersion;
    if (!loaded || streamingRef.current || unmountedRef.current) return;
    let cancelled = false;
    api.conversations
      .get(conversationId)
      .then((fresh) => {
        if (cancelled || streamingRef.current || unmountedRef.current) return;
        applyDetail(fresh);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataVersion, loaded, conversationId, applyDetail]);

  // ⌘/ / Ctrl+/ toggles the PDF viewer.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "/") {
        event.preventDefault();
        if (isMobile) {
          setMobileTab((prev) => (prev === "chat" && viewerDocs.length > 0 ? "pdf" : "chat"));
        } else {
          togglePdfPane();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobile, togglePdfPane, viewerDocs.length]);

  /* ------------------------------------------------------------ early returns */
  if (!detail || !conv) {
    return (
      <div className="flex h-[calc(100dvh-70px-env(safe-area-inset-bottom))] overflow-hidden bg-canvas lg:h-dvh">
        {railCollapsed ? null : (
          <HistoryRail
            activeId={conversationId}
            refreshKey={historyKey}
            onCollapse={() => updateRail(true)}
            className="hidden lg:flex"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-14 shrink-0 items-center gap-1.5 border-b border-separator bg-[var(--bg-glass)] px-2.5 backdrop-blur-2xl sm:px-3">
            <Link
              href="/history"
              className="press grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary lg:hidden"
              aria-label="Back to history"
            >
              <ChevronLeft className="size-5" />
            </Link>
            {railCollapsed ? (
              <button
                type="button"
                onClick={() => updateRail(false)}
                aria-label="Show chat history"
                title="Show chat history"
                className="press hidden size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary lg:grid"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
            ) : null}
            <span className="truncate text-[14.5px] font-semibold text-primary">Chat</span>
            <div className="ml-auto">
              <HeaderActions />
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center px-5">
            {notFound ? (
              <EmptyState
                icon={<MessageSquareText />}
                title="Conversation not found"
                description="This chat may have been deleted, or the link is no longer valid."
                action={
                  <>
                    <Link
                      href="/chat"
                      className="press inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover"
                    >
                      Start a new chat
                    </Link>
                    <Link
                      href="/history"
                      className="press inline-flex h-10 items-center rounded-full bg-fill px-4 text-[14px] font-semibold text-primary hover:bg-fill-strong"
                    >
                      Back to history
                    </Link>
                  </>
                }
              />
            ) : loadError ? (
              <EmptyState
                icon={<CircleAlert />}
                title="We couldn't load this chat"
                description={loadError}
                action={
                  <Button onClick={() => void loadDetail()} loading={loading}>
                    Try again
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col items-center gap-3 text-muted">
                <Loader2 className="size-6 animate-spin text-accent" />
                <p className="text-[13px] font-medium">Opening conversation…</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ render */
  const handleShareChat = async () => {
    try {
      const res = await api.shares.create({ resource_type: "conversation", resource_id: conversationId });
      const url = `${window.location.origin}${res.share.url || `/share/${res.share.token}`}`;
      try {
        await navigator.clipboard?.writeText(url);
        toast.success("Share link copied", url);
      } catch {
        toast.success("Share link created", url);
      }
    } catch (err) {
      toast.error("Couldn't create share link", errorMessage(err));
    }
  };

  const menuItems: MenuItemDef[] = [
    { label: "Rename chat", icon: PencilLine, onClick: () => setRenameOpen(true) },
    {
      label: conv.is_pinned ? "Unpin chat" : "Pin chat",
      icon: conv.is_pinned ? PinOff : Pin,
      onClick: () => void handleTogglePin(),
    },
    { label: "Change sources", icon: FolderInput, onClick: () => setScopeSheetOpen(true) },
    {
      label: exporting === "md" ? "Exporting Markdown…" : "Export as Markdown",
      icon: FileDown,
      separatorBefore: true,
      disabled: Boolean(exporting),
      onClick: () => void handleExport("md"),
    },
    {
      label: exporting === "txt" ? "Exporting text…" : "Export as Text",
      icon: FileDown,
      disabled: Boolean(exporting),
      onClick: () => void handleExport("txt"),
    },
    {
      label: exporting === "pdf" ? "Exporting PDF…" : "Export as PDF",
      icon: FileDown,
      disabled: Boolean(exporting),
      onClick: () => void handleExport("pdf"),
    },
    {
      label: "Create share link",
      icon: Share2,
      separatorBefore: true,
      onClick: () => void handleShareChat(),
    },
    {
      label: conv.is_archived ? "Unarchive chat" : "Archive chat",
      icon: conv.is_archived ? ArchiveRestore : Archive,
      onClick: () => void handleToggleArchive(),
    },
    {
      label: "Delete chat",
      icon: Trash2,
      tone: "danger",
      separatorBefore: true,
      onClick: () => setDeleteOpen(true),
    },
  ];

  const totalMessages = messages.filter((m) => !m.pending).length;
  const scopeInitial: ScopeSelection = {
    scope_mode: conv.scope_mode,
    collection_id: conv.collection_id,
    document_ids: detail.linked_document_ids || [],
  };

  return (
    <div className="flex h-[calc(100dvh-70px-env(safe-area-inset-bottom))] overflow-hidden bg-canvas lg:h-dvh">
      {railCollapsed ? null : (
        <HistoryRail
          activeId={conversationId}
          refreshKey={historyKey}
          onCollapse={() => updateRail(true)}
          className="hidden lg:flex"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Workspace header */}
        <div className="shrink-0 border-b border-separator bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150">
          <header className="flex h-14 items-center gap-1 px-2 sm:gap-1.5 sm:px-3">
            <Link
              href="/history"
              className="press grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary lg:hidden"
              aria-label="Back to history"
            >
              <ChevronLeft className="size-5" />
            </Link>
            {railCollapsed ? (
              <button
                type="button"
                onClick={() => updateRail(false)}
                aria-label="Show chat history"
                title="Show chat history"
                className="press hidden size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary lg:grid"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
            ) : null}

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setRenameOpen(true)}
                title="Rename chat"
                className="press group flex max-w-full items-center gap-1.5 rounded-[10px] px-1.5 py-0.5 text-left transition-colors hover:bg-fill/70"
              >
                <span className="truncate text-[14.5px] font-semibold tracking-[-0.012em] text-primary">
                  {conv.title}
                </span>
                <PencilLine className="size-3.5 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
              <div className="flex items-center gap-1.5 px-1.5 text-[11.5px] leading-tight text-faint">
                {conv.is_pinned ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-accent">
                    <Pin className="size-3" />
                    Pinned
                  </span>
                ) : null}
                {conv.is_pinned ? <span aria-hidden>·</span> : null}
                <span className="truncate">
                  {hasReadyDocs ? pluralize(detail.documents.length, "source PDF") : "No ready sources"}
                </span>
                <span aria-hidden>·</span>
                <span className="shrink-0 tabular">{pluralize(totalMessages, "message")}</span>
                {conv.is_archived ? (
                  <>
                    <span aria-hidden>·</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-warning">
                      <Archive className="size-3" />
                      Archived
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={togglePdfPane}
              aria-pressed={pdfPaneOpen}
              aria-label={pdfPaneOpen ? "Hide PDF viewer" : "Show PDF viewer"}
              title="Toggle PDF viewer (⌘/)"
              className={cn(
                "press hidden h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors lg:inline-flex",
                pdfPaneOpen
                  ? "bg-accent-soft text-accent hover:bg-accent-soft/80"
                  : "text-muted hover:bg-fill hover:text-primary",
              )}
            >
              <FileText className="size-4" />
              PDF
            </button>
            <ActionMenu items={menuItems} label="Chat actions" width={236} />
            <HeaderActions className="ml-0.5" />
          </header>

          {/* Mobile Chat | PDF segmented control */}
          <div className="px-3 pb-2.5 lg:hidden">
            <SegmentedControl
              fullWidth
              ariaLabel="Switch between chat and PDF"
              value={mobileTab}
              onChange={(value) => setMobileTab(value)}
              options={[
                { value: "chat", label: "Chat", icon: <MessageSquareText /> },
                { value: "pdf", label: "PDF", icon: <FileText />, disabled: viewerDocs.length === 0 },
              ]}
            />
          </div>
        </div>

        {/* Split panes */}
        <div
          ref={splitRef}
          className="flex min-h-0 flex-1"
          style={{ "--pdf-w": `${split}%` } as CSSProperties}
        >
          {/* PDF pane */}
          <aside
            aria-label="PDF viewer"
            className={cn(
              "min-h-0 min-w-0 flex-1 flex-col bg-secondary",
              mobileTab === "pdf" ? "flex" : "hidden",
              pdfPaneOpen ? "lg:flex lg:w-[var(--pdf-w)] lg:flex-none" : "lg:hidden",
            )}
          >
            {viewerDocs.length > 0 ? (
              <PdfViewer
                documents={viewerDocs}
                activeDocumentId={effectiveActiveDocId}
                onActiveDocumentChange={(id) => setActivePdfId(id)}
                highlight={highlight}
                className="min-h-0 flex-1"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <span className="grid size-12 place-items-center rounded-[15px] bg-surface text-faint shadow-card dark:border dark:border-white/10">
                  <FileText className="size-5" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-primary">Nothing to preview yet</p>
                  <p className="mt-1 max-w-[270px] text-[12.5px] leading-relaxed text-muted">
                    Add a ready PDF to this chat&apos;s sources and its pages will appear here for citation
                    jumps.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<FolderInput className="size-4" />}
                    onClick={() => setScopeSheetOpen(true)}
                  >
                    Change sources
                  </Button>
                  <Link
                    href="/library"
                    className="press inline-flex h-8 items-center rounded-[10px] bg-accent-soft px-3 text-[13px] font-semibold text-accent hover:bg-accent hover:text-on-accent"
                  >
                    Open Library
                  </Link>
                </div>
              </div>
            )}
          </aside>

          {/* Resizable divider */}
          {pdfPaneOpen ? (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize PDF and chat panes"
              aria-valuemin={MIN_SPLIT}
              aria-valuemax={MAX_SPLIT}
              aria-valuenow={Math.round(split)}
              tabIndex={0}
              onPointerDown={startDrag}
              onDoubleClick={() => applySplit(DEFAULT_SPLIT)}
              onKeyDown={onDividerKeyDown}
              title="Drag to resize · double-click to reset"
              className="group relative hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center outline-none lg:flex"
            >
              <span
                className="h-full w-px bg-separator transition-all group-hover:w-[3px] group-hover:bg-accent/50 group-focus-visible:w-[3px] group-focus-visible:bg-accent group-active:w-[3px] group-active:bg-accent"
                aria-hidden
              />
            </div>
          ) : null}

          {/* Chat pane */}
          <section
            aria-label="Conversation"
            className={cn(
              "min-h-0 min-w-0 flex-1 flex-col bg-surface",
              mobileTab === "chat" ? "flex" : "hidden",
              "lg:flex",
            )}
          >
            <SourceChipBar
              scopeMode={conv.scope_mode}
              documents={detail.documents}
              collection={detail.collection}
              onEdit={() => setScopeSheetOpen(true)}
              className="shrink-0"
              extra={
                <span className="hidden items-center gap-1 text-[11.5px] text-faint xl:inline-flex">
                  <span className="tabular">⌘/</span> toggles PDF
                </span>
              }
            />

            {/* No ready sources banner */}
            {!hasReadyDocs ? (
              <div className="mx-3 mt-3 flex shrink-0 flex-col gap-2.5 rounded-[16px] border border-warning/30 bg-warning-soft/60 px-4 py-3 sm:mx-5 sm:flex-row sm:items-center">
                <TriangleAlert className="size-4 shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold leading-snug text-primary">
                    No ready PDFs in this chat&apos;s scope
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                    Wait for indexing to finish, switch to different sources, or upload a PDF to ask questions.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setScopeSheetOpen(true)}>
                    Change sources
                  </Button>
                  <Link
                    href="/library"
                    className="press inline-flex h-8 items-center rounded-[10px] bg-surface px-3 text-[13px] font-semibold text-primary shadow-sm hover:bg-fill"
                  >
                    Library
                  </Link>
                </div>
              </div>
            ) : null}

            {/* Thread + jump button */}
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div
                ref={scrollRef}
                onScroll={handleThreadScroll}
                className="thin-scrollbar min-h-0 flex-1 overflow-y-auto"
              >
                <div className="mx-auto w-full max-w-[840px] px-4 pb-6 pt-5 sm:px-6 sm:pt-6">
                  {messages.length === 0 && !streaming ? (
                    <div className="flex flex-col items-center justify-center px-1 py-6 text-center sm:py-12">
                      <span className="grid size-14 place-items-center rounded-[18px] bg-gradient-to-br from-accent to-indigo text-white shadow-[0_6px_20px_var(--accent-ring)]">
                        <Sparkles className="size-6" strokeWidth={2.1} />
                      </span>
                      <h2 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-primary sm:text-[26px]">
                        Ask across your PDFs
                      </h2>
                      <p className="mt-1.5 max-w-[440px] text-[13.5px] leading-relaxed text-muted">
                        Every answer is grounded in your documents with page-level citations. Tap any citation to
                        jump to the highlighted passage in the PDF.
                      </p>
                      {hasReadyDocs ? (
                        <div className="mt-6 grid w-full max-w-[620px] gap-2 sm:grid-cols-2">
                          {EMPTY_PROMPTS.map((idea) => {
                            const Icon = idea.icon;
                            return (
                              <button
                                key={idea.title}
                                type="button"
                                onClick={() => void runStreamRef.current({ mode: "send", content: idea.text })}
                                className="press group flex items-start gap-3 rounded-[16px] border border-separator bg-surface p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card"
                              >
                                <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-accent-soft text-accent">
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
                    </div>
                  ) : (
                    <div className="space-y-5 sm:space-y-6">
                      {messages.map((message, index) => {
                        const isLast = index === messages.length - 1;
                        const isStreamingMessage = streaming && message.id === pendingId;
                        const isLastAssistant = message.role === "assistant" && isLast && !isStreamingMessage;
                        return (
                          <MessageItem
                            key={message.id}
                            message={message}
                            streaming={isStreamingMessage}
                            streamStatus={isStreamingMessage ? phase : null}
                            streamError={
                              isStreamingMessage ? liveError : isLastAssistant && finalError ? finalError : null
                            }
                            isLastAssistant={isLastAssistant}
                            activeCitationNum={activeCitationNum}
                            onCitationOpen={handleCitationOpen}
                            onCitationHover={handleCitationHover}
                            onCitationHoverEnd={handleCitationHoverEnd}
                            onRegenerate={handleRegenerate}
                            onFeedback={handleFeedback}
                            onToggleSave={handleToggleSave}
                            onFollowup={handleFollowup}
                            onExpandScope={handleExpandScope}
                            canExpandScope={conv.scope_mode !== "all"}
                            onRephrase={handleRephrase}
                            actionsLocked={streaming || expanding || Boolean(savedBusyId)}
                          />
                        );
                      })}

                      {awaitingAnswer && lastMessage ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-[14px] border border-separator bg-secondary px-3.5 py-2.5 sm:ml-11">
                          <span className="min-w-0 flex-1 text-[13px] leading-snug text-muted">
                            {hasReadyDocs
                              ? "No answer was saved for this question yet."
                              : "Add a ready PDF to generate an answer."}
                          </span>
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            disabled={!canRegenerate}
                            className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent disabled:opacity-40"
                          >
                            <RefreshCw className="size-3.5" />
                            Regenerate answer
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>

              {showJump ? (
                <button
                  type="button"
                  onClick={() => scrollToLatest(true)}
                  className="press absolute bottom-3 left-1/2 z-10 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-separator bg-surface/95 px-3.5 text-[12.5px] font-semibold text-primary shadow-float backdrop-blur-xl transition-colors hover:bg-surface dark:border-white/10"
                >
                  <ArrowDown className="size-3.5 text-accent" />
                  {streaming ? "New answer below" : "Jump to latest"}
                </button>
              ) : null}
            </div>

            {/* Composer dock */}
            <div className="shrink-0 border-t border-separator bg-surface/90 px-3 pb-2.5 pt-2.5 backdrop-blur-xl sm:px-5">
              <div className="mx-auto w-full max-w-[840px]">
                {sendError ? (
                  <div
                    role="alert"
                    className="mb-2.5 flex items-start gap-2.5 rounded-[14px] border border-danger/25 bg-danger-soft px-3.5 py-2.5"
                  >
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-snug text-primary">
                        Couldn&apos;t send that message
                      </p>
                      <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{sendError.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSendError(null)}
                      aria-label="Dismiss error"
                      className="press grid size-6 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : null}

                <div className="suggested-chip-scroll mb-2 flex items-center gap-1.5 overflow-x-auto px-0.5 pb-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.docx,.pptx,.xlsx,application/pdf,text/plain,text/markdown,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    multiple
                    className="hidden"
                    onChange={(event) => handleAttachFiles(event.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={streaming}
                    title="Upload a PDF to your library"
                    className="press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-separator-strong px-2.5 text-[12px] font-semibold text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                  >
                    <Paperclip className="size-3.5" />
                    Attach PDF
                  </button>
                  <span className="mx-0.5 h-4 w-px shrink-0 bg-separator" aria-hidden />
                  {QUICK_PILLS.map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => handleQuickPrompt(pill.prompt)}
                      disabled={streaming || !hasReadyDocs}
                      title={pill.prompt}
                      className="press inline-flex h-7 shrink-0 items-center rounded-full bg-fill px-2.5 text-[12px] font-semibold text-muted transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <Composer
                  value={input}
                  onChange={setInput}
                  prompts={prompts}
                  onSubmit={() => {
                    const match = input.trim().match(/^\/([a-z0-9_-]+)(?:\s+([\s\S]*))?$/i);
                    const prompt = match ? prompts.find((item) => item.slug.toLowerCase() === match[1].toLowerCase()) : undefined;
                    const content = prompt ? `${prompt.body}${match?.[2] ? `\n\n${match[2]}` : ""}` : input;
                    void runStreamRef.current({ mode: "send", content });
                  }}
                  onStop={handleStop}
                  streaming={streaming}
                  disabled={!hasReadyDocs}
                  placeholder={
                    hasReadyDocs
                      ? detail.documents.length === 1
                        ? `Ask anything about “${detail.documents[0].title}”…`
                        : `Ask anything across ${detail.documents.length} PDFs…`
                      : undefined
                  }
                  autoFocus={!isMobile}
                  focusSignal={focusSignal}
                  footerHint={
                    streaming ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                        {phase === "finalizing" ? "Saving answer…" : "Generating a grounded answer…"}
                      </span>
                    ) : undefined
                  }
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Hover card (desktop) */}
      <CitationHoverCard
        citation={hover?.citation ?? null}
        anchorRect={hover?.rect ?? null}
        onOpenSource={(citation) => jumpToCitation(citation)}
        onMouseEnter={handleTooltipEnter}
        onMouseLeave={handleCitationHoverEnd}
        onDismiss={clearHover}
      />

      {/* Citation bottom sheet (mobile) */}
      <CitationSheet
        citation={citationSheet}
        open={Boolean(citationSheet)}
        onClose={() => setCitationSheet(null)}
        onOpenPdf={(citation) => jumpToCitation(citation)}
      />

      {/* Scope picker */}
      <ScopePickerSheet
        open={scopeSheetOpen}
        onClose={() => setScopeSheetOpen(false)}
        initial={scopeInitial}
        onApply={handleScopeApply}
        title="Change chat sources"
        description="Pick which PDFs the assistant searches for your next questions. Earlier answers keep their original citations."
        applyLabel="Apply sources"
      />

      {/* Rename */}
      <PromptDialog
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename chat"
        description="Give this conversation a short, recognizable title."
        label="Title"
        initialValue={conv.title}
        placeholder="e.g. Q3 vs Q4 revenue analysis"
        confirmLabel="Save title"
        maxLength={240}
        onSubmit={async (value) => {
          const res = await api.conversations.update(conversationId, { title: value });
          setDetail((prev) => (prev ? { ...prev, conversation: res.conversation } : prev));
          setHistoryKey((k) => k + 1);
          setRenameOpen(false);
          toast.success("Chat renamed");
        }}
      />

      {/* Delete */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this conversation?"
        description={
          <>
            &ldquo;{conv.title}&rdquo; and all its messages will be permanently removed. Saved answers stay in
            your notebook.
          </>
        }
        confirmLabel="Delete chat"
        tone="danger"
        onConfirm={handleDelete}
      />
    </div>
  );
}

"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  CornerDownRight,
  Gauge,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  Wand2,
  ArrowUpRight,
} from "lucide-react";
import { cn, formatTime } from "@/lib/format";
import type { Citation, Message, StreamErrorEvent } from "@/lib/types";
import { Markdown } from "@/components/chat/markdown";
import { CitationChip, citationNum } from "@/components/chat/citation-pill";

export interface MessageItemProps {
  message: Message;
  streaming?: boolean;
  streamStatus?: "waiting" | "streaming" | "finalizing" | null;
  streamError?: StreamErrorEvent | null;
  isLastAssistant?: boolean;
  activeCitationNum?: number | null;
  onCitationOpen?: (citation: Citation | undefined, anchor: HTMLElement | null) => void;
  onCitationHover?: (citation: Citation | undefined, anchor: HTMLElement) => void;
  onCitationHoverEnd?: () => void;
  onRegenerate?: (message: Message) => void;
  onFeedback?: (message: Message, value: 1 | -1) => void;
  onToggleSave?: (message: Message) => void;
  onFollowup?: (question: string) => void;
  onExpandScope?: () => void;
  canExpandScope?: boolean;
  onRephrase?: () => void;
  actionsLocked?: boolean;
}

function ModelBadge({ model }: { model: string | null }) {
  if (!model) return null;
  const clean = model.replace(/^grounded-/, "").replace(/\s*\(provider fallback\)/, " · fallback");
  return (
    <span className="hidden max-w-[200px] truncate rounded-full bg-fill px-2 py-0.5 text-[10.5px] font-semibold text-faint sm:inline-block">
      {clean}
    </span>
  );
}

function ActionButton({
  label,
  active = false,
  tone = "default",
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  tone?: "default" | "success" | "danger";
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "press grid size-8 place-items-center rounded-full transition-colors [&>svg]:size-[15px]",
        active && tone === "success" && "bg-success-soft text-success",
        active && tone === "danger" && "bg-danger-soft text-danger",
        active && tone === "default" && "bg-accent-soft text-accent",
        !active && "text-faint hover:bg-fill hover:text-primary",
      )}
    >
      {children}
    </button>
  );
}

function AssistantAvatar({ muted = false }: { muted?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-accent to-indigo text-white shadow-[0_3px_10px_var(--accent-ring)]",
        muted && "opacity-70",
      )}
      aria-hidden
    >
      <Sparkles className="size-4" strokeWidth={2.2} />
    </span>
  );
}

function MessageItemImpl({
  message,
  streaming = false,
  streamStatus = null,
  streamError = null,
  isLastAssistant = false,
  activeCitationNum = null,
  onCitationOpen,
  onCitationHover,
  onCitationHoverEnd,
  onRegenerate,
  onFeedback,
  onToggleSave,
  onFollowup,
  onExpandScope,
  canExpandScope = false,
  onRephrase,
  actionsLocked = false,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[88%] flex-col items-end gap-1 sm:max-w-[78%]">
          <div className="whitespace-pre-wrap break-words rounded-[20px] rounded-br-[6px] bg-accent px-4 py-2.5 text-[14.5px] leading-relaxed text-on-accent shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
            {message.content}
          </div>
          {message.created_at ? (
            <span className="px-1 text-[11px] text-faint tabular">{formatTime(message.created_at)}</span>
          ) : null}
        </div>
      </div>
    );
  }

  const isRefusal = Boolean(message.low_confidence && message.citations.length === 0);
  const citedNums = new Set(message.citations.map((citation) => citationNum(citation)));
  const waiting = streaming && !message.content && !streamError;
  const followups = message.suggested_followups || [];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be blocked in some browsers; ignore silently.
    }
  };

  return (
    <div className="group/msg flex items-start gap-3">
      <div className="pt-0.5">
        <AssistantAvatar muted={waiting} />
      </div>
      <div className="min-w-0 flex-1">
        {/* Meta line */}
        <div className="flex min-h-[22px] flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-semibold text-primary">PDFChat</span>
          {isRefusal && !streaming ? (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10.5px] font-semibold text-warning">
              Not enough evidence
            </span>
          ) : null}
          <ModelBadge model={streaming ? null : message.model_name} />
          {!streaming && message.grounding && !isRefusal ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular",
                message.grounding.evidence_confidence >= 0.7
                  ? "bg-success-soft text-success"
                  : message.grounding.evidence_confidence >= 0.45
                    ? "bg-warning-soft text-warning"
                    : "bg-danger-soft text-danger",
              )}
              title="Evidence confidence based on retrieval coverage and keyword match"
            >
              <Gauge className="size-3" />
              {Math.round(message.grounding.evidence_confidence * 100)}% confidence
            </span>
          ) : null}
          {message.created_at && !streaming ? (
            <span className="text-[11.5px] text-faint tabular">{formatTime(message.created_at)}</span>
          ) : null}
          {streaming && streamStatus === "finalizing" ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent">
              <span className="size-1.5 animate-pulse rounded-full bg-accent" />
              Finalizing
            </span>
          ) : null}
        </div>

        {/* Body */}
        <div className="mt-1.5">
          {waiting ? (
            <div className="max-w-[420px] space-y-2.5 py-1" role="status" aria-live="polite">
              <div className="flex items-center gap-2 text-[13px] font-medium text-muted">
                <span className="flex items-center gap-1">
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.3s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.15s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent" />
                </span>
                {streamStatus === "waiting" ? "Searching your PDFs…" : "Reading the best passages…"}
              </div>
              <div className="shimmer h-3.5 w-[92%] rounded-full" />
              <div className="shimmer h-3.5 w-[78%] rounded-full" />
              <div className="shimmer h-3.5 w-[54%] rounded-full" />
            </div>
          ) : isRefusal ? (
            <div className="overflow-hidden rounded-[18px] border border-warning/30 bg-warning-soft/55">
              <div className="px-4 pb-2 pt-3.5 sm:px-5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-[9px] bg-warning/15 text-warning">
                    <TriangleAlert className="size-4" />
                  </span>
                  <p className="text-[13px] font-semibold leading-snug text-primary">
                    I couldn&apos;t ground an answer in the selected PDFs
                  </p>
                </div>
                <div className="mt-2.5 pl-0 sm:pl-[38px]">
                  <Markdown
                    content={message.content}
                    citations={message.citations}
                    activeCitationNum={activeCitationNum}
                    onCitationOpen={onCitationOpen}
                    onCitationHover={onCitationHover}
                    onCitationHoverEnd={onCitationHoverEnd}
                    className="text-[14.5px] text-secondary"
                  />
                  {streaming && message.content ? <span className="caret-blink" aria-hidden /> : null}
                </div>
              </div>
              {!streaming ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-warning/20 bg-surface/50 px-4 py-3 sm:px-5">
                  {canExpandScope && onExpandScope ? (
                    <button
                      type="button"
                      onClick={onExpandScope}
                      disabled={actionsLocked}
                      className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-warning px-3 text-[12.5px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      <ArrowUpRight className="size-3.5" />
                      Expand to all PDFs &amp; retry
                    </button>
                  ) : null}
                  {onRephrase ? (
                    <button
                      type="button"
                      onClick={onRephrase}
                      disabled={actionsLocked}
                      className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[12.5px] font-semibold text-primary shadow-sm transition-colors hover:bg-fill disabled:opacity-40 dark:bg-white/10"
                    >
                      <Wand2 className="size-3.5" />
                      Rephrase question
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : message.content ? (
            <div className="text-[14.5px] sm:text-[15px]">
              <Markdown
                content={message.content}
                citations={message.citations}
                activeCitationNum={activeCitationNum}
                onCitationOpen={onCitationOpen}
                onCitationHover={onCitationHover}
                onCitationHoverEnd={onCitationHoverEnd}
              />
              {streaming ? <span className="caret-blink" aria-hidden /> : null}
            </div>
          ) : streamError ? (
            <div className="flex items-start gap-2.5 rounded-[16px] border border-danger/20 bg-danger-soft px-4 py-3">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-primary">I couldn&apos;t finish that answer</p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                  {streamError.message || "Something went wrong while generating the answer."}
                </p>
                {onRegenerate && !streaming ? (
                  <button
                    type="button"
                    onClick={() => onRegenerate(message)}
                    disabled={actionsLocked}
                    className="press mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[12.5px] font-semibold text-danger shadow-sm hover:bg-fill disabled:opacity-40 dark:bg-white/10"
                  >
                    <RefreshCw className="size-3.5" />
                    Try again
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {streaming && message.content && streamStatus === "finalizing" ? (
            <p className="mt-2 text-[12px] text-faint">Saving answer…</p>
          ) : null}

          {streamError && message.content && !streaming ? (
            <div className="mt-2.5 flex items-start gap-2 rounded-[12px] bg-warning-soft px-3 py-2 text-[12.5px] leading-snug text-secondary">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
              <span>{streamError.message || "The stream was interrupted."}</span>
            </div>
          ) : null}
        </div>

        {/* Sources row */}
        {!isRefusal && message.citations.length > 0 ? (
          <div className="mt-3.5">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">
                Sources · {message.citations.length}
              </span>
              <span className="h-px flex-1 bg-separator" aria-hidden />
            </div>
            <div className="suggested-chip-scroll flex flex-wrap items-center gap-1.5">
              {message.citations.map((citation) => {
                const num = citationNum(citation);
                const available = citation.source_available !== false && Boolean(citation.document_id);
                return (
                  <CitationChip
                    key={`${num}-${citation.id || citation.chunk_id || citation.page}`}
                    citation={citation}
                    onClick={available && onCitationOpen ? () => onCitationOpen(citation, null) : undefined}
                    className={cn(!available && "opacity-50")}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

        {!streaming && message.grounding && !isRefusal ? (
          <div className="mt-2.5">
            <button
              type="button"
              aria-expanded={showWhy}
              onClick={() => setShowWhy((value) => !value)}
              className="press inline-flex items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-semibold text-muted transition-colors hover:bg-accent-soft hover:text-accent"
            >
              <Gauge className="size-3.5" />
              Why this answer?
            </button>
            {showWhy ? (
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-[14px] bg-fill/50 p-3 sm:grid-cols-5">
                {[
                  { label: "Evidence confidence", value: `${Math.round(message.grounding.evidence_confidence * 100)}%` },
                  { label: "Coverage", value: `${Math.round(message.grounding.coverage * 100)}%` },
                  { label: "Dense score", value: message.grounding.dense_score.toFixed(3) },
                  { label: "Keyword score", value: message.grounding.keyword_score.toFixed(3) },
                  { label: "Sources considered", value: String(message.grounding.sources_considered) },
                ].map((metric) => (
                  <div key={metric.label}>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-faint">{metric.label}</p>
                    <p className="mt-0.5 text-[13px] font-semibold tabular text-primary">{metric.value}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Action row */}
        {!streaming && message.content ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-0.5">
            <ActionButton label={copied ? "Copied" : "Copy answer"} active={copied} onClick={() => void handleCopy()}>
              {copied ? <Check strokeWidth={2.6} /> : <Copy />}
            </ActionButton>
            {onToggleSave && message.id && !message.pending ? (
              <ActionButton
                label={message.saved_note_id ? "Remove from saved answers" : "Save answer"}
                active={Boolean(message.saved_note_id)}
                onClick={() => onToggleSave(message)}
              >
                {message.saved_note_id ? <BookmarkCheck /> : <Bookmark />}
              </ActionButton>
            ) : null}
            {onFeedback && message.id && !message.pending ? (
              <>
                <ActionButton
                  label="Helpful"
                  tone="success"
                  active={message.feedback === 1}
                  onClick={() => onFeedback(message, 1)}
                >
                  <ThumbsUp />
                </ActionButton>
                <ActionButton
                  label="Not helpful"
                  tone="danger"
                  active={message.feedback === -1}
                  onClick={() => onFeedback(message, -1)}
                >
                  <ThumbsDown />
                </ActionButton>
              </>
            ) : null}
            {isLastAssistant && onRegenerate && message.id && !message.pending ? (
              <ActionButton
                label="Regenerate answer"
                onClick={() => onRegenerate(message)}
              >
                <RefreshCw />
              </ActionButton>
            ) : null}
            {isLastAssistant && citedNums.size > 0 ? (
              <span className="ml-1 hidden text-[11.5px] text-faint sm:inline">
                Click a <span className="font-semibold text-accent">[n]</span> pill or source chip to open the cited page
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Suggested follow-ups */}
        {!streaming && isLastAssistant && !isRefusal && followups.length > 0 && onFollowup ? (
          <div className="mt-3.5">
            <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">Follow up</p>
            <div className="suggested-chip-scroll flex flex-wrap gap-1.5">
              {followups.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => onFollowup(question)}
                  disabled={actionsLocked}
                  className="press inline-flex max-w-full items-center gap-1.5 rounded-full border border-separator bg-surface px-3 py-1.5 text-left text-[12.5px] font-medium text-primary shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:opacity-40 dark:border-white/10"
                >
                  <CornerDownRight className="size-3.5 shrink-0 text-faint" />
                  <span className="line-clamp-2">{question}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const MessageItem = memo(MessageItemImpl);

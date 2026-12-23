"use client";

import { useCallback, useEffect, useRef } from "react";
import { ArrowUp, Square } from "lucide-react";
import { cn } from "@/lib/format";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  streaming?: boolean;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  /** Increment to programmatically focus the textarea (e.g. "Rephrase question"). */
  focusSignal?: number;
  className?: string;
  maxLength?: number;
  footerHint?: React.ReactNode;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming = false,
  disabled = false,
  placeholder = "Ask anything about your PDFs…",
  autoFocus = false,
  focusSignal = 0,
  className,
  maxLength = 8000,
  footerHint,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);

  const resize = useCallback(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    const next = Math.min(node.scrollHeight, 176);
    node.style.height = `${Math.max(48, next)}px`;
    node.style.overflowY = node.scrollHeight > 176 ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  useEffect(() => {
    if (autoFocus) {
      const timer = window.setTimeout(() => textareaRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
  }, [autoFocus]);

  useEffect(() => {
    if (focusSignal <= 0) return;
    const node = textareaRef.current;
    if (!node) return;
    node.focus();
    const length = node.value.length;
    try {
      node.setSelectionRange(length, length);
    } catch {
      // ignore
    }
    resize();
  }, [focusSignal, resize]);

  const canSend = value.trim().length > 0 && !disabled;
  const showStop = streaming;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      if (composingRef.current || event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (streaming) return;
      if (canSend) onSubmit();
    }
  };

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "relative flex items-end gap-2 rounded-[24px] border bg-surface p-2 pl-4 shadow-[0_2px_14px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-150 dark:border-white/10",
          disabled
            ? "border-separator opacity-70"
            : "border-separator focus-within:border-accent/60 focus-within:shadow-[0_2px_18px_rgba(0,0,0,0.08),0_0_0_4px_var(--accent-soft)]",
        )}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value.slice(0, maxLength))}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          rows={1}
          disabled={disabled}
          placeholder={disabled ? "Add a ready PDF to start asking…" : placeholder}
          aria-label="Message"
          className="thin-scrollbar min-h-[48px] flex-1 resize-none bg-transparent py-[11px] text-[15px] leading-[1.55] text-primary outline-none placeholder:text-faint disabled:cursor-not-allowed"
        />
        <div className="flex shrink-0 items-center gap-1 pb-0.5">
          {showStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating"
              className="press grid size-11 place-items-center rounded-full bg-primary text-[var(--bg-surface)] shadow-sm transition-transform hover:brightness-110"
            >
              <Square className="size-[15px] fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (canSend) onSubmit();
              }}
              disabled={!canSend}
              aria-label="Send message"
              title="Send message (Enter)"
              className={cn(
                "press grid size-11 place-items-center rounded-full transition-all duration-150",
                canSend
                  ? "bg-accent text-on-accent shadow-[0_2px_8px_var(--accent-ring)] hover:bg-accent-hover"
                  : "bg-fill text-faint",
              )}
            >
              <ArrowUp className="size-5" strokeWidth={2.6} />
            </button>
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 px-2 text-[11.5px] text-faint">
        {footerHint ?? (
          <span className="hidden sm:inline">
            <kbd className="font-sans font-semibold text-muted">Enter</kbd> to send ·{" "}
            <kbd className="font-sans font-semibold text-muted">Shift + Enter</kbd> for a new line
          </span>
        )}
        <span className={cn("tabular", value.length > maxLength * 0.9 && "font-semibold text-warning")}>
          {value.length > maxLength * 0.75 ? `${value.length.toLocaleString()} / ${maxLength.toLocaleString()}` : ""}
        </span>
      </div>
    </div>
  );
}

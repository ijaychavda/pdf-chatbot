"use client";

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";
import { Button } from "@/components/ui/button";

const SIZE_CLASS = {
  sm: "sm:max-w-[400px]",
  md: "sm:max-w-[500px]",
  lg: "sm:max-w-[680px]",
  xl: "sm:max-w-[900px]",
  full: "sm:max-w-[1120px]",
} as const;

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
  bodyClassName?: string;
  hideClose?: boolean;
  headerClassName?: string;
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  className,
  bodyClassName,
  hideClose = false,
  headerClassName,
}: SheetProps) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = panel.querySelector<HTMLElement>(
        "input:not([type=hidden]), textarea, select, button:not([data-sheet-close])",
      );
      (focusable ?? panel).focus({ preventScroll: true });
    }, 60);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "Dialog"}
            tabIndex={-1}
            initial={{ opacity: 0, y: 48, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.85 }}
            className={cn(
              "relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-pop outline-none sm:max-h-[86dvh] sm:rounded-[24px] dark:border dark:border-white/10",
              SIZE_CLASS[size],
              className,
            )}
          >
            <div className="flex justify-center pb-1 pt-2.5 sm:hidden" aria-hidden>
              <span className="h-1.5 w-10 rounded-full bg-fill-strong" />
            </div>
            {title || !hideClose ? (
              <div className={cn("flex items-start gap-3 px-5 pb-3 pt-3 sm:px-6 sm:pt-5", headerClassName)}>
                <div className="min-w-0 flex-1">
                  {title ? (
                    <h2 className="text-[19px] font-semibold leading-tight tracking-[-0.015em] text-primary">{title}</h2>
                  ) : null}
                  {description ? <p className="mt-1 text-[13.5px] leading-snug text-muted">{description}</p> : null}
                </div>
                {!hideClose ? (
                  <button
                    type="button"
                    data-sheet-close
                    aria-label="Close"
                    onClick={onClose}
                    className="press -mr-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
                  >
                    <X className="size-[18px]" />
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className={cn("thin-scrollbar min-h-0 flex-1", bodyClassName ?? "overflow-y-auto px-5 pb-5 sm:px-6")}>
              {children}
            </div>
            {footer ? (
              <div className="flex items-center justify-end gap-2 border-t border-separator bg-surface px-5 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:rounded-b-[24px] sm:px-6 sm:pb-4">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => Promise<void> | void;
  children?: ReactNode;
  confirmDisabled?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  onConfirm,
  children,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) {
      setBusy(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!mounted) return null;

  const handleConfirm = async () => {
    if (busy || confirmDisabled) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-5">
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !busy && onClose()}
            aria-hidden
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
            className="relative z-10 w-full max-w-[360px] overflow-hidden rounded-[24px] bg-surface shadow-pop dark:border dark:border-white/10"
          >
            <div className="px-5 pb-4 pt-5 text-center">
              <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-primary">{title}</h2>
              {description ? (
                <div className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{description}</div>
              ) : null}
              {children ? <div className="mt-4 text-left">{children}</div> : null}
            </div>
            <div className="grid grid-cols-2 gap-px border-t border-separator bg-separator">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="press bg-surface py-3.5 text-[15px] font-medium text-muted transition-colors hover:bg-secondary disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy || confirmDisabled}
                onClick={handleConfirm}
                className={cn(
                  "press bg-surface py-3.5 text-[15px] font-semibold transition-colors hover:bg-secondary disabled:opacity-50",
                  tone === "danger" ? "text-danger" : "text-accent",
                )}
              >
                {busy ? "Working…" : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/** A lightweight prompt dialog with a single input (rename, create, tag…). */
export function PromptDialog({
  open,
  onClose,
  title,
  description,
  label,
  initialValue = "",
  placeholder,
  confirmLabel = "Save",
  onSubmit,
  maxLength,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  label?: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  onSubmit: (value: string) => Promise<void> | void;
  maxLength?: number;
  children?: ReactNode;
}) {
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setError(null);
      setBusy(false);
    }
  }, [open, initialValue]);

  const submit = async () => {
    const cleaned = value.trim();
    if (!cleaned) {
      setError("This field can't be empty.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="space-y-3"
      >
        {label ? (
          <label className="block text-[13px] font-medium text-muted" htmlFor="prompt-dialog-input">
            {label}
          </label>
        ) : null}
        <input
          id="prompt-dialog-input"
          className="input-base"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          aria-invalid={error ? "true" : undefined}
        />
        {error ? <p className="text-[13px] text-danger">{error}</p> : null}
        {children}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}

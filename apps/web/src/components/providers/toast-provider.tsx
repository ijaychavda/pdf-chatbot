"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastTone = "info" | "success" | "error" | "warning";

interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "tone">> {
  id: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

interface ToastFn {
  (options: ToastOptions): void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
}

interface ToastContextValue {
  toast: ToastFn;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, ReactNode> = {
  success: <CheckCircle2 className="size-[18px] text-success" strokeWidth={2.2} />,
  error: <AlertCircle className="size-[18px] text-danger" strokeWidth={2.2} />,
  warning: <TriangleAlert className="size-[18px] text-warning" strokeWidth={2.2} />,
  info: <Info className="size-[18px] text-accent" strokeWidth={2.2} />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (options: ToastOptions) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        tone: options.tone ?? "info",
        action: options.action,
      };
      setItems((prev) => [...prev.slice(-3), item]);
      const timeout = options.duration ?? (item.tone === "error" ? 6000 : 3800);
      const timer = setTimeout(() => dismiss(id), timeout);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const toast = useMemo<ToastFn>(() => {
    const fn = ((options: ToastOptions) => push(options)) as ToastFn;
    fn.success = (title, description) => push({ title, description, tone: "success" });
    fn.error = (title, description) => push({ title, description, tone: "error" });
    fn.info = (title, description) => push({ title, description, tone: "info" });
    fn.warning = (title, description) => push({ title, description, tone: "warning" });
    return fn;
  }, [push]);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 top-0 z-[130] flex flex-col items-center gap-2 px-4 pt-[max(14px,env(safe-area-inset-top))]"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: -18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
              className="pointer-events-auto w-full max-w-[400px]"
              role="status"
            >
              <div className="ios-glass-strong flex items-start gap-3 rounded-[20px] px-4 py-3 shadow-float">
                <span className="mt-0.5 shrink-0">{TONE_ICON[item.tone]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold leading-snug text-primary">{item.title}</p>
                  {item.description ? (
                    <p className="mt-0.5 text-[13px] leading-snug text-muted">{item.description}</p>
                  ) : null}
                  {item.action ? (
                    <button
                      type="button"
                      onClick={() => {
                        item.action?.onClick();
                        dismiss(item.id);
                      }}
                      className="mt-1.5 text-[13px] font-semibold text-accent hover:underline"
                    >
                      {item.action.label}
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(item.id)}
                  className="-mr-1 -mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
                >
                  <X className="size-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

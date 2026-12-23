"use client";

import { AnimatePresence, motion } from "motion/react";
import { Ellipsis, type LucideIcon } from "lucide-react";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";

export interface MenuItemDef {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  tone?: "default" | "danger";
  separatorBefore?: boolean;
  disabled?: boolean;
  hint?: string;
}

/** Compute fixed coordinates for a popover anchored to an element. */
export function useAnchoredPosition(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  width: number,
  options: { align?: "start" | "end"; estimateHeight?: number; offset?: number } = {},
) {
  const { align = "end", estimateHeight = 240, offset = 8 } = options;
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const update = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = align === "end" ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, vw - width - 8));
    let top = rect.bottom + 6;
    if (top + estimateHeight > vh - 8) {
      top = Math.max(8, rect.top - estimateHeight - 6);
      if (top < 8) top = Math.max(8, vh - estimateHeight - 8);
    }
    setPos({ top, left: Math.max(8, left) });
  }, [anchorRef, width, align, estimateHeight]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, update]);

  return pos;
}

export function FloatingPanel({
  open,
  anchorRef,
  onClose,
  width,
  align = "end",
  estimateHeight = 240,
  className,
  children,
  labelledBy,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  width: number;
  align?: "start" | "end";
  estimateHeight?: number;
  className?: string;
  children: ReactNode;
  labelledBy?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = useAnchoredPosition(open, anchorRef, width, { align, estimateHeight });

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, anchorRef]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && pos ? (
        <motion.div
          ref={panelRef}
          role="menu"
          aria-labelledby={labelledBy}
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          style={{ position: "fixed", top: pos.top, left: pos.left, width }}
          className={cn(
            "z-[115] origin-top overflow-hidden rounded-[16px] border border-separator bg-surface p-1.5 shadow-pop dark:border-white/10",
            className,
          )}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

export function ActionMenu({
  items,
  trigger,
  align = "end",
  width = 224,
  label = "More actions",
}: {
  items: MenuItemDef[];
  trigger?: ReactNode;
  align?: "start" | "end";
  width?: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);

  const visible = items.filter(Boolean);
  const estimate = visible.reduce((total, item) => total + 36 + (item.separatorBefore ? 9 : 0), 16);

  return (
    <>
      <span
        ref={anchorRef}
        className="inline-flex"
        onClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && event.target === anchorRef.current) {
            event.preventDefault();
            setOpen((value) => !value);
          }
        }}
      >
        {trigger && isValidElement(trigger) ? (
          cloneElement(trigger as React.ReactElement<{ "aria-expanded"?: boolean; "aria-haspopup"?: string }>, {
            "aria-expanded": open,
            "aria-haspopup": "menu",
          })
        ) : (
          <button
            type="button"
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={open}
            className="press grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary"
          >
            <Ellipsis className="size-[18px]" />
          </button>
        )}
      </span>
      <FloatingPanel
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        width={width}
        align={align}
        estimateHeight={estimate}
      >
        {visible.map((item, index) => {
          const Icon = item.icon;
          return (
            <div key={`${item.label}-${index}`}>
              {item.separatorBefore ? <div className="mx-2 my-1.5 h-px bg-separator" /> : null}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  item.onClick?.();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors disabled:opacity-40",
                  item.tone === "danger"
                    ? "text-danger hover:bg-danger-soft"
                    : "text-primary hover:bg-fill",
                )}
              >
                {Icon ? (
                  <Icon
                    className={cn("size-4 shrink-0", item.tone === "danger" ? "text-danger" : "text-muted")}
                    strokeWidth={2}
                  />
                ) : null}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint ? <span className="text-[11.5px] text-faint">{item.hint}</span> : null}
              </button>
            </div>
          );
        })}
      </FloatingPanel>
    </>
  );
}

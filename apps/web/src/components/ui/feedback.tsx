import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin", className)} aria-hidden />;
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-separator bg-secondary px-1.5 font-sans text-[10.5px] font-semibold text-muted",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-[12px]", className)} aria-hidden />;
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/5", className)}>
      <Skeleton className="h-28 w-full rounded-[12px]" />
      <Skeleton className="mt-3 h-4 w-3/4" />
      <Skeleton className="mt-2 h-3 w-1/2" />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "px-4 py-8" : "px-6 py-12",
        className,
      )}
    >
      {icon ? (
        <div className="mb-4 grid size-14 place-items-center rounded-[18px] bg-accent-soft text-accent [&>svg]:size-6">
          {icon}
        </div>
      ) : null}
      <h3 className={cn("font-semibold tracking-[-0.01em] text-primary", compact ? "text-[15px]" : "text-[17px]")}>
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-[380px] text-[13.5px] leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function InlineError({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        "rounded-[12px] border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium leading-snug text-danger",
        className,
      )}
    >
      {message}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3 px-1", className)}>
      <div className="min-w-0">
        <h2 className="text-[19px] font-semibold leading-tight tracking-[-0.015em] text-primary sm:text-[21px]">
          {title}
        </h2>
        {subtitle ? <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

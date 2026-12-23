import { Check, Loader2, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/format";

export type BadgeTone = "gray" | "accent" | "success" | "warning" | "danger" | "indigo";

const TONE_CLASS: Record<BadgeTone, string> = {
  gray: "bg-fill text-muted",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  indigo: "bg-indigo-soft text-indigo",
};

export function Badge({
  tone = "gray",
  children,
  className,
  icon,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-[18px] tracking-[0.01em]",
        TONE_CLASS[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

interface StatusMeta {
  label: string;
  tone: BadgeTone;
  spinning?: boolean;
  icon?: "check" | "x" | "alert";
}

const STATUS_META: Record<string, StatusMeta> = {
  uploading: { label: "Uploading", tone: "accent", spinning: true },
  queued: { label: "Queued", tone: "gray" },
  parsing: { label: "Parsing", tone: "accent", spinning: true },
  ocr: { label: "OCR", tone: "warning", spinning: true },
  indexing: { label: "Indexing", tone: "indigo", spinning: true },
  ready: { label: "Ready", tone: "success", icon: "check" },
  failed: { label: "Failed", tone: "danger", icon: "x" },
  duplicate: { label: "Already added", tone: "gray", icon: "check" },
  canceled: { label: "Canceled", tone: "gray" },
};

export function statusLabel(status: string): string {
  return STATUS_META[status]?.label ?? status;
}

export function StatusBadge({
  status,
  className,
  label,
}: {
  status: string;
  className?: string;
  label?: string;
}) {
  const meta = STATUS_META[status] ?? { label: status, tone: "gray" as BadgeTone };
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.spinning ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
      {meta.icon === "check" ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
      {meta.icon === "x" ? <X className="size-3" strokeWidth={3} aria-hidden /> : null}
      {meta.icon === "alert" ? <TriangleAlert className="size-3" aria-hidden /> : null}
      {label ?? meta.label}
    </Badge>
  );
}

export function ProgressBar({
  value,
  className,
  tone = "accent",
}: {
  value: number;
  className?: string;
  tone?: "accent" | "success" | "danger" | "warning";
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const toneClass =
    tone === "success" ? "bg-success" : tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-accent";
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-fill", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", toneClass)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 44,
  stroke = 5,
  className,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--fill)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      {children ? <span className="absolute inset-0 grid place-items-center">{children}</span> : null}
    </div>
  );
}

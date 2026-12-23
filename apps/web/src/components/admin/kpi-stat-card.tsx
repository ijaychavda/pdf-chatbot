"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn, formatNumber } from "@/lib/format";
import { Skeleton } from "@/components/ui/feedback";

const TONE_CLASS = {
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  indigo: "bg-indigo-soft text-indigo",
} as const;

const HL_CLASS = {
  accent: "hover:border-accent/30",
  success: "hover:border-success/30",
  warning: "hover:border-warning/30",
  danger: "hover:border-danger/30",
  indigo: "hover:border-indigo/30",
} as const;

export type KpiTone = keyof typeof TONE_CLASS;

interface KpiStatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: number | null;
  deltaLabel?: string;
  icon?: ReactNode;
  tone?: KpiTone;
  href?: string;
  loading?: boolean;
  className?: string;
}

export function KpiStatCard({
  label,
  value,
  hint,
  delta = null,
  deltaLabel = "vs prior period",
  icon,
  tone = "accent",
  href,
  loading = false,
  className,
}: KpiStatCardProps) {
  const cardClass = cn(
    "group relative flex flex-col overflow-hidden rounded-[20px] border border-transparent bg-surface p-4 text-left shadow-card transition-all duration-200 dark:border-white/[0.06]",
    href && `press hover:-translate-y-0.5 hover:shadow-float ${HL_CLASS[tone]}`,
    className,
  );

  if (loading) {
    return (
      <div className={cardClass}>
        <div className="flex items-start justify-between gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="size-8 rounded-[10px]" />
        </div>
        <Skeleton className="mt-3 h-8 w-24" />
        <Skeleton className="mt-2.5 h-3 w-28" />
      </div>
    );
  }

  const deltaPositive = delta !== null && delta > 0;
  const deltaNegative = delta !== null && delta < 0;

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-semibold leading-snug text-muted">{label}</span>
        {icon ? (
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] [&>svg]:size-4", TONE_CLASS[tone])}>
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[28px] font-bold leading-none tracking-[-0.03em] text-primary tabular">
        {typeof value === "number" ? formatNumber(value) : value}
      </p>
      <div className="mt-2 flex min-w-0 items-center gap-1.5">
        {delta !== null ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-[12px] font-semibold tabular",
              deltaPositive ? "text-success" : deltaNegative ? "text-danger" : "text-faint",
            )}
          >
            {deltaPositive ? (
              <ArrowUpRight className="size-3.5" />
            ) : deltaNegative ? (
              <ArrowDownRight className="size-3.5" />
            ) : (
              <Minus className="size-3.5" />
            )}
            {delta > 0 ? "+" : ""}
            {delta}%
          </span>
        ) : null}
        {hint ? (
          <span className="truncate text-[12px] leading-snug text-muted" title={typeof hint === "string" ? hint : undefined}>
            {hint}
          </span>
        ) : null}
        {delta !== null && !hint ? (
          <span className="truncate text-[12px] leading-snug text-faint">{deltaLabel}</span>
        ) : null}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cardClass}>
        {body}
      </Link>
    );
  }
  return <div className={cardClass}>{body}</div>;
}

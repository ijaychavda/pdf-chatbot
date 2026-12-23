"use client";

import { useId } from "react";
import { cn } from "@/lib/format";

export function BrandMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4AA8FF" />
          <stop offset="0.55" stopColor="#0A84FF" />
          <stop offset="1" stopColor="#0062DB" />
        </linearGradient>
        <linearGradient id={`page-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EAF3FF" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11.5" fill={`url(#bg-${id})`} />
      <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="11" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
      <path
        d="M12.2 8.2h10.3l5.9 5.9v15.1a2.1 2.1 0 0 1-2.1 2.1H12.2a2.1 2.1 0 0 1-2.1-2.1V10.3a2.1 2.1 0 0 1 2.1-2.1Z"
        fill={`url(#page-${id})`}
      />
      <path d="M22.5 8.2v4.4a1.5 1.5 0 0 0 1.5 1.5h4.4" fill="#C7E0FF" />
      <path d="M13.7 19.6h10.4M13.7 23.4h10.4M13.7 27.2h6" stroke="#0A7CFF" strokeWidth="1.75" strokeLinecap="round" />
      <path
        d="M31.6 6.2l1.05 2.55 2.55 1.05-2.55 1.05L31.6 13.4l-1.05-2.55L28 9.8l2.55-1.05L31.6 6.2Z"
        fill="#FFD60A"
      />
    </svg>
  );
}

export function BrandLockup({
  className,
  compact = false,
  subtitle = "RAG Workspace",
}: {
  className?: string;
  compact?: boolean;
  subtitle?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className={compact ? "size-9" : "size-10"} />
      {!compact ? (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[16px] font-bold tracking-[-0.02em] text-primary">PDFChat</p>
          <p className="truncate text-[11px] font-medium tracking-[0.01em] text-faint">{subtitle}</p>
        </div>
      ) : null}
    </div>
  );
}

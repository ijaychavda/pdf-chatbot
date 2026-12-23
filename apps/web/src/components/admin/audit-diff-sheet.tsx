"use client";

import { ArrowRight, Lock } from "lucide-react";
import { cn, formatDateTime } from "@/lib/format";
import type { AuditLogOut } from "@/lib/types";
import { Sheet } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/feedback";

function stringify(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function ValueCell({ value, changed }: { value: unknown; changed: boolean }) {
  const text = stringify(value);
  const redacted = text === "[REDACTED]";
  return (
    <span
      className={cn(
        "block whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed",
        redacted ? "italic text-faint" : "text-primary",
        changed && !redacted && "rounded-[6px] bg-warning-soft px-1.5 py-0.5 text-warning",
      )}
    >
      {text}
    </span>
  );
}

export function AuditDiffSheet({
  open,
  onClose,
  log,
}: {
  open: boolean;
  onClose: () => void;
  log: AuditLogOut | null;
}) {
  const before = log?.before_json ?? null;
  const after = log?.after_json ?? null;
  const keys = Array.from(
    new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]),
  ).sort();
  const hasSnapshots = before !== null || after !== null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title={log ? log.action : "Audit entry"}
      description={
        log
          ? `${log.actor_email || "System"} · ${formatDateTime(log.created_at)}`
          : undefined
      }
    >
      {!log ? (
        <div className="space-y-2.5">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{log.action}</Badge>
            <Badge tone="gray">
              {log.target_type}
              {log.target_id ? ` · ${log.target_id.slice(0, 12)}${log.target_id.length > 12 ? "…" : ""}` : ""}
            </Badge>
            {hasSnapshots ? (
              <Badge tone="indigo" icon={<Lock className="size-3" />}>
                Secrets redacted
              </Badge>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-[16px] bg-secondary/70 p-3.5 text-[12.5px] sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-faint">Actor</dt>
              <dd className="truncate font-medium text-primary">{log.actor_email || "System"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-faint">Actor user id</dt>
              <dd className="truncate font-mono text-[11.5px] text-muted">{log.actor_user_id || "—"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-faint">Target</dt>
              <dd className="truncate font-medium text-primary">
                {log.target_type}
                {log.target_id ? ` · ${log.target_id}` : ""}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-faint">IP address</dt>
              <dd className="truncate font-medium text-primary">{log.ip_address || "—"}</dd>
            </div>
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-faint">User agent</dt>
              <dd className="break-words text-muted">{log.user_agent || "—"}</dd>
            </div>
          </dl>

          {!hasSnapshots ? (
            <p className="rounded-[14px] bg-fill/60 px-3.5 py-3 text-[13px] text-muted">
              This audit entry doesn&apos;t include before/after snapshots.
            </p>
          ) : (
            <div className="overflow-hidden rounded-[16px] border border-separator">
              <div className="hidden grid-cols-[minmax(120px,0.7fr)_1fr_auto_1fr] items-center gap-3 bg-secondary px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-faint md:grid">
                <span>Field</span>
                <span>Before</span>
                <span className="w-4" aria-hidden />
                <span>After</span>
              </div>
              {keys.length === 0 ? (
                <p className="px-3.5 py-4 text-[13px] text-muted">Both snapshots are empty objects.</p>
              ) : (
                <div className="divide-y divide-separator">
                  {keys.map((key) => {
                    const beforeValue = before?.[key];
                    const afterValue = after?.[key];
                    const changed = JSON.stringify(beforeValue) !== JSON.stringify(afterValue);
                    return (
                      <div
                        key={key}
                        className={cn(
                          "px-3.5 py-2.5",
                          changed ? "bg-warning-soft/20" : "bg-transparent",
                        )}
                      >
                        <div className="mb-1 flex items-center gap-2 md:hidden">
                          <span className="font-mono text-[12px] font-semibold text-primary">{key}</span>
                          {changed ? <Badge tone="warning">changed</Badge> : null}
                        </div>
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(120px,0.7fr)_1fr_auto_1fr] md:items-start md:gap-3">
                          <span className="hidden font-mono text-[12px] font-semibold text-primary md:block">
                            {key}
                            {changed ? (
                              <span className="mt-1 block w-fit">
                                <Badge tone="warning">changed</Badge>
                              </span>
                            ) : null}
                          </span>
                          <div className="min-w-0">
                            <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-[0.04em] text-faint md:hidden">
                              Before
                            </span>
                            <ValueCell value={beforeValue} changed={changed} />
                          </div>
                          <ArrowRight
                            className={cn("hidden size-4 md:block", changed ? "text-warning" : "text-faint")}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-[0.04em] text-faint md:hidden">
                              After
                            </span>
                            <ValueCell value={afterValue} changed={changed} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

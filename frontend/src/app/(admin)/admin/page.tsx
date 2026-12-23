"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  FileText,
  GraduationCap,
  HardDrive,
  MessageSquareText,
  ShieldCheck,
  ThumbsUp,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage, formatBytes, formatRelative, initials } from "@/lib/format";
import type { AdminOverview, AdminUserRow, AuditLogOut } from "@/lib/types";
import { AuditDiffSheet } from "@/components/admin/audit-diff-sheet";
import { KpiStatCard } from "@/components/admin/kpi-stat-card";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5 ${className ?? ""}`}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-primary">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const ROLE_TONE: Record<string, "gray" | "indigo" | "warning" | "danger"> = {
  user: "gray",
  moderator: "indigo",
  admin: "warning",
  super_admin: "danger",
};

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [recentUsers, setRecentUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AuditLogOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogOut | null>(null);
  const [usage, setUsage] = useState<Array<{ date: string; value: number }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [overviewRes, usersRes, logsRes, usageRes] = await Promise.allSettled([
      api.admin.overview(),
      api.admin.users.list({ limit: 5, sort: "created_desc" }),
      api.admin.auditLogs.list({ limit: 6 }),
      api.admin.ai.timeseries("messages", "7d"),
    ]);
    if (overviewRes.status === "fulfilled") setOverview(overviewRes.value);
    if (usersRes.status === "fulfilled") setRecentUsers(usersRes.value.items);
    if (logsRes.status === "fulfilled") setLogs(logsRes.value.items);
    if (usageRes.status === "fulfilled") setUsage(usageRes.value.points);
    if (overviewRes.status === "rejected") setError(errorMessage(overviewRes.reason));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const failedDocs = overview?.documents.by_status?.failed ?? 0;
  const suspended = overview?.users.suspended ?? 0;
  const thumbsDown = overview?.ai.thumbs_down ?? 0;
  const needsAttention = failedDocs + suspended + thumbsDown;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">Overview</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Platform health, storage, AI usage, and recent moderation activity.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
            Refresh
          </Button>
          <Link
            href="/admin/security"
            className="press inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-separator bg-surface px-3 text-[13px] font-semibold text-primary hover:bg-secondary"
          >
            <ShieldCheck className="size-4" />
            Security
          </Link>
          <Link
            href="/admin/users"
            className="press inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-accent px-3 text-[13px] font-semibold text-on-accent hover:bg-accent-hover"
          >
            <Users className="size-4" />
            Manage users
          </Link>
        </div>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      {/* KPI cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiStatCard
          label="Active users"
          value={overview?.users.active ?? 0}
          hint={overview ? `${overview.users.total} total · +${overview.users.new_7d} this week` : undefined}
          icon={<Users />}
          tone="accent"
          href="/admin/users"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Documents"
          value={overview?.documents.total ?? 0}
          hint={overview ? `${overview.documents.ready} ready · ${overview.documents.pages} pages` : undefined}
          icon={<FileText />}
          tone="indigo"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Storage used"
          value={overview ? formatBytes(overview.storage.used_bytes) : "—"}
          hint={overview ? `${overview.storage.usage_pct}% of ${formatBytes(overview.storage.quota_bytes)} quota` : undefined}
          icon={<HardDrive />}
          tone="warning"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Conversations"
          value={overview?.content.conversations ?? 0}
          hint={overview ? `${overview.content.messages} messages · ${overview.content.saved_notes} saved` : undefined}
          icon={<MessageSquareText />}
          tone="success"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Avg answer latency"
          value={overview?.ai.avg_latency_ms != null ? `${Math.round(overview.ai.avg_latency_ms)} ms` : "—"}
          hint={overview ? `${overview.ai.tokens_total.toLocaleString()} tokens used` : undefined}
          icon={<Clock />}
          tone="accent"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Positive feedback"
          value={overview?.ai.thumbs_up_ratio != null ? `${Math.round(overview.ai.thumbs_up_ratio * 100)}%` : "—"}
          hint={overview ? `${overview.ai.thumbs_up} up · ${overview.ai.thumbs_down} down` : undefined}
          icon={<ThumbsUp />}
          tone="success"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Quiz average"
          value={overview ? `${overview.ai.avg_quiz_score}%` : "—"}
          hint={overview ? `${overview.ai.quizzes_completed} completed of ${overview.ai.quizzes_total}` : undefined}
          icon={<GraduationCap />}
          tone="indigo"
          loading={loading && !overview}
        />
        <KpiStatCard
          label="Active sessions"
          value={overview?.sessions.active ?? 0}
          hint="Signed-in devices right now"
          icon={<Activity />}
          tone="warning"
          href="/admin/security"
          loading={loading && !overview}
        />
      </div>

      {/* Health + attention */}
      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
        <Panel
          title="System health"
          subtitle="Live runtime status"
          action={
            overview ? (
              <Badge tone={overview.system.status === "ok" ? "success" : "warning"}>
                {overview.system.status === "ok" ? "Operational" : "Degraded"}
              </Badge>
            ) : null
          }
        >
          {overview ? (
            <div className="space-y-2.5 text-[13px]">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="gray">DB · {overview.system.database}</Badge>
                <Badge tone={overview.system.storage === "ok" ? "success" : "danger"}>
                  Storage · {overview.system.storage}
                </Badge>
                <Badge tone={overview.system.ai_mode === "provider" ? "indigo" : "accent"}>
                  AI · {overview.system.ai_mode}
                </Badge>
                <Badge tone="gray">Embeddings · {overview.system.embedding_mode}</Badge>
              </div>
              <dl className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">LLM model</dt>
                  <dd className="truncate font-medium text-primary">{overview.system.llm_model || "Local extractive"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Embedding model</dt>
                  <dd className="truncate font-medium text-primary">{overview.system.embedding_model}</dd>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="text-muted">Storage quota</span>
                    <span className="font-semibold tabular text-primary">{overview.storage.usage_pct}%</span>
                  </div>
                  <ProgressBar
                    value={overview.storage.usage_pct}
                    tone={overview.storage.usage_pct >= 90 ? "danger" : overview.storage.usage_pct >= 75 ? "warning" : "accent"}
                    className="h-1.5"
                  />
                </div>
              </dl>
            </div>
          ) : (
            <Skeleton className="h-36 w-full" />
          )}
        </Panel>

        <Panel
          title="Needs attention"
          subtitle="Failed documents, suspended accounts, and negative feedback"
          action={
            <Badge tone={needsAttention > 0 ? "warning" : "success"}>
              {needsAttention > 0 ? `${needsAttention} items` : "All clear"}
            </Badge>
          }
        >
          {overview ? (
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <Link
                href="/admin/users?status=suspended"
                className="press rounded-[14px] bg-secondary/70 p-3 transition-colors hover:bg-fill"
              >
                <p className="text-[21px] font-bold tabular text-primary">{suspended}</p>
                <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-muted">Suspended users</p>
              </Link>
              <div className="rounded-[14px] bg-secondary/70 p-3">
                <p className="text-[21px] font-bold tabular text-primary">{failedDocs}</p>
                <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-muted">Failed documents</p>
              </div>
              <div className="rounded-[14px] bg-secondary/70 p-3">
                <p className="text-[21px] font-bold tabular text-primary">{thumbsDown}</p>
                <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-muted">Negative feedback</p>
              </div>
            </div>
          ) : (
            <Skeleton className="h-20 w-full" />
          )}
          {overview && failedDocs > 0 ? (
            <p className="mt-3 flex items-start gap-1.5 text-[12.5px] leading-snug text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {failedDocs} document{failedDocs === 1 ? "" : "s"} failed ingestion and may need a retry.
            </p>
          ) : null}
        </Panel>

        <Panel
          title="Quick actions"
          subtitle="Common administrative tasks"
        >
          <div className="grid grid-cols-1 gap-2">
            <Link
              href="/admin/users"
              className="press flex items-center gap-3 rounded-[14px] bg-secondary/70 p-3 transition-colors hover:bg-fill"
            >
              <span className="grid size-9 place-items-center rounded-[11px] bg-accent-soft text-accent">
                <UserPlus className="size-[17px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-primary">Create or manage users</span>
                <span className="block text-[11.5px] text-muted">Roles, plans, quotas, suspension</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-faint" />
            </Link>
            <Link
              href="/admin/security"
              className="press flex items-center gap-3 rounded-[14px] bg-secondary/70 p-3 transition-colors hover:bg-fill"
            >
              <span className="grid size-9 place-items-center rounded-[11px] bg-indigo-soft text-indigo">
                <ShieldCheck className="size-[17px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-primary">Review sessions & audit logs</span>
                <span className="block text-[11.5px] text-muted">Revoke device sessions, inspect changes</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-faint" />
            </Link>
          </div>
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title="7-day message volume"
        subtitle="Daily chat messages across all users"
        action={
          <Link href="/admin/ai" className="text-[12.5px] font-semibold text-accent hover:underline">
            Open analytics
          </Link>
        }
      >
        {usage.length === 0 ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="flex h-28 items-end gap-2">
            {usage.map((point) => {
              const max = Math.max(1, ...usage.map((item) => item.value));
              return (
                <div key={point.date} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] font-semibold tabular text-muted opacity-0 group-hover:opacity-100">{point.value}</span>
                  <div
                    className="w-full max-w-[44px] rounded-t-[6px] bg-accent/80 transition-colors group-hover:bg-accent"
                    style={{ height: `${Math.max(4, (point.value / max) * 100)}%` }}
                    title={`${point.date}: ${point.value}`}
                  />
                  <span className="text-[10px] text-faint">{point.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Recent activity */}
      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-2 xl:gap-4">
        <Panel
          title="Recent signups"
          subtitle="Newest accounts across the platform"
          action={
            <Link href="/admin/users" className="text-[12.5px] font-semibold text-accent hover:underline">
              View all
            </Link>
          }
        >
          {loading && recentUsers.length === 0 ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : recentUsers.length === 0 ? (
            <EmptyState compact title="No accounts yet" description="New signups will appear here." />
          ) : (
            <div className="divide-y divide-separator">
              {recentUsers.map((user) => (
                <Link
                  key={user.id}
                  href={`/admin/users/${user.id}`}
                  className="flex items-center gap-3 py-2.5 transition-colors first:pt-0 last:pb-0 hover:opacity-80"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">
                    {user.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={user.avatar_url} alt="" className="size-9 rounded-full object-cover" />
                    ) : (
                      initials(user.full_name || user.email)
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-primary">{user.full_name}</span>
                      <Badge tone={ROLE_TONE[user.role] ?? "gray"}>{user.role === "super_admin" ? "super admin" : user.role}</Badge>
                    </span>
                    <span className="block truncate text-[12px] text-muted">{user.email}</span>
                  </span>
                  <span className="shrink-0 text-[11.5px] tabular text-faint">{formatRelative(user.created_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="Recent audit activity"
          subtitle="Administrative and security events"
          action={
            <Link href="/admin/security?tab=audit" className="text-[12.5px] font-semibold text-accent hover:underline">
              View all
            </Link>
          }
        >
          {loading && logs.length === 0 ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <EmptyState compact title="No audit activity yet" description="Admin changes will be recorded here." />
          ) : (
            <div className="divide-y divide-separator">
              {logs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLog(log)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition-colors first:pt-0 last:pb-0 hover:opacity-80"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-fill text-muted">
                    <Activity className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-primary">{log.action}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {log.actor_email || "System"}
                      {log.target_type ? ` · ${log.target_type}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11.5px] tabular text-faint">{formatRelative(log.created_at)}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <AuditDiffSheet open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)} log={selectedLog} />
    </div>
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Copy,
  Check,
  FileText,
  FolderOpen,
  KeyRound,
  LogOut,
  MessageSquareText,
  Pencil,
  ScrollText,
  UserCog,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatDateTime, formatRelative, initials } from "@/lib/format";
import type {
  AdminSessionRow,
  AdminUserDetail,
  AdminUserRow,
  AuditLogOut,
  Role,
} from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";
import { AuditDiffSheet } from "@/components/admin/audit-diff-sheet";
import { ReauthConfirmDialog } from "@/components/admin/reauth-confirm-dialog";
import { UserFormSheet } from "@/components/admin/user-form-sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, PromptDialog, Sheet } from "@/components/ui/sheet";
import { SegmentedControl } from "@/components/ui/segmented";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type TabKey =
  | "overview"
  | "documents"
  | "collections"
  | "conversations"
  | "quizzes"
  | "saved"
  | "sessions"
  | "audit";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "documents", label: "Documents" },
  { key: "collections", label: "Collections" },
  { key: "conversations", label: "Conversations" },
  { key: "quizzes", label: "Quizzes" },
  { key: "saved", label: "Saved Notes" },
  { key: "sessions", label: "Sessions" },
  { key: "audit", label: "Audit History" },
];

const ROLE_TONE: Record<Role, "gray" | "indigo" | "warning" | "danger"> = {
  user: "gray",
  moderator: "indigo",
  admin: "warning",
  super_admin: "danger",
};

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "gray"> = {
  active: "success",
  suspended: "warning",
  deleted: "danger",
  pending_verification: "gray",
};

function StatTile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-[16px] bg-secondary/70 p-3.5">
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-faint">{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-none tracking-[-0.02em] tabular text-primary">{value}</p>
      {hint ? <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

export default function AdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params?.id;
  const router = useRouter();
  const { user: actor, refreshUser } = useAuth();
  const { toast } = useToast();
  const actorRole = actor?.role ?? "user";
  const isSuperAdmin = actorRole === "super_admin";
  const canMutate = actorRole === "admin" || actorRole === "super_admin";

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");
  const [selectedLog, setSelectedLog] = useState<AuditLogOut | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [impersonateOpen, setImpersonateOpen] = useState(false);
  const [deleteState, setDeleteState] = useState<{ open: boolean; mode: "soft" | "hard" }>({
    open: false,
    mode: "soft",
  });
  const [resetLink, setResetLink] = useState<{ url: string; expires: number } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.admin.users.get(userId);
      setDetail(data);
      const [sessionsRes, auditRes] = await Promise.allSettled([
        api.admin.sessions.list({ user_id: userId, limit: 50 }),
        api.admin.auditLogs.list({ target_id: userId, target_type: "user", limit: 50 }),
      ]);
      if (sessionsRes.status === "fulfilled") setSessions(sessionsRes.value.items);
      if (auditRes.status === "fulfilled") setAuditLogs(auditRes.value.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const target = detail?.user ?? null;
  const usage = detail?.usage;
  const canManage = Boolean(
    target &&
      canMutate &&
      (actorRole === "super_admin" || !["admin", "super_admin"].includes(target.role) || target.id === actor?.id),
  );

  const tabCounts = useMemo<Partial<Record<TabKey, number>>>(() => {
    if (!usage) return {};
    return {
      documents: usage.documents,
      collections: usage.collections,
      conversations: usage.conversations,
      quizzes: usage.quizzes_total,
      saved: usage.saved_notes,
      sessions: usage.active_sessions,
      audit: detail?.recent_audit_logs.length ?? 0,
    };
  }, [usage, detail]);

  const doActivate = async () => {
    if (!target) return;
    try {
      await api.admin.users.activate(target.id);
      setActivateOpen(false);
      toast.success("User activated");
      await load();
    } catch (err) {
      toast.error("Couldn't activate user", errorMessage(err));
    }
  };

  const doReset = async () => {
    if (!target) return;
    try {
      const result = await api.admin.users.resetPassword(target.id, false);
      setResetConfirmOpen(false);
      setResetLink({ url: result.reset_url, expires: result.expires_in_minutes });
    } catch (err) {
      toast.error("Couldn't create reset link", errorMessage(err));
    }
  };

  const doRevokeAll = async () => {
    if (!target) return;
    try {
      const result = await api.admin.users.revokeSessions(target.id);
      setRevokeOpen(false);
      toast.success("Sessions revoked", `${result.revoked} session${result.revoked === 1 ? "" : "s"} signed out.`);
      await load();
    } catch (err) {
      toast.error("Couldn't revoke sessions", errorMessage(err));
    }
  };

  const doRevokeOne = async (sessionId: string) => {
    try {
      await api.admin.sessions.revoke(sessionId);
      toast.success("Session revoked");
      await load();
    } catch (err) {
      toast.error("Couldn't revoke session", errorMessage(err));
    }
  };

  const doImpersonate = async () => {
    if (!target) return;
    try {
      await api.admin.users.impersonate(target.id);
      setImpersonateOpen(false);
      await refreshUser();
      toast.info("Impersonation started", `You are now viewing as ${target.email}.`);
      router.push("/dashboard");
    } catch (err) {
      toast.error("Couldn't impersonate user", errorMessage(err));
    }
  };

  const copyLink = async () => {
    if (!resetLink) return;
    try {
      await navigator.clipboard.writeText(resetLink.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy");
    }
  };

  if (error && !detail) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent">
          <ArrowLeft className="size-4" /> Back to users
        </Link>
        <InlineError message={error} className="mt-4" />
        <Button variant="outline" className="mt-4" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <Link
        href="/admin/users"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted transition-colors hover:text-accent"
      >
        <ArrowLeft className="size-4" /> Back to users
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        {loading && !detail ? (
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-14 rounded-full" />
            <div>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="mt-2 h-4 w-64" />
            </div>
          </div>
        ) : target ? (
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-soft text-[17px] font-bold text-accent">
              {target.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={target.avatar_url} alt="" className="size-14 rounded-full object-cover" />
              ) : (
                initials(target.full_name || target.email)
              )}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[25px] font-bold leading-tight tracking-[-0.02em] text-primary">
                {target.full_name}
              </h1>
              <p className="truncate text-[13.5px] text-muted">{target.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge tone={ROLE_TONE[target.role]}>{target.role === "super_admin" ? "super admin" : target.role}</Badge>
                <Badge tone={STATUS_TONE[target.status] ?? "gray"}>{target.status.replace("_", " ")}</Badge>
                <Badge tone={target.plan_tier === "free" ? "gray" : target.plan_tier === "pro" ? "indigo" : "accent"}>
                  {target.plan_tier}
                </Badge>
                {target.email_verified ? <Badge tone="success">Verified</Badge> : <Badge tone="gray">Unverified</Badge>}
                {target.force_password_reset ? <Badge tone="warning">Reset required</Badge> : null}
              </div>
            </div>
          </div>
        ) : null}

        {target && canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} leftIcon={<Pencil className="size-3.5" />}>
              Edit
            </Button>
            {target.status === "active" ? (
              <Button
                variant="danger-soft"
                size="sm"
                onClick={() => setSuspendOpen(true)}
                disabled={target.id === actor?.id}
                leftIcon={<Ban className="size-3.5" />}
              >
                Suspend
              </Button>
            ) : target.status === "suspended" ? (
              <Button
                variant="tinted"
                size="sm"
                onClick={() => setActivateOpen(true)}
                leftIcon={<CheckCircle2 className="size-3.5" />}
              >
                Activate
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={() => setResetConfirmOpen(true)} leftIcon={<KeyRound className="size-3.5" />}>
              Reset password
            </Button>
            <Button variant="outline" size="sm" onClick={() => setRevokeOpen(true)} leftIcon={<LogOut className="size-3.5" />}>
              Revoke sessions
            </Button>
            {isSuperAdmin &&
            target.id !== actor?.id &&
            target.status === "active" &&
            !["admin", "super_admin"].includes(target.role) ? (
              <Button variant="outline" size="sm" onClick={() => setImpersonateOpen(true)} leftIcon={<UserCog className="size-3.5" />}>
                Impersonate
              </Button>
            ) : null}
            <Button
              variant="danger-soft"
              size="sm"
              onClick={() => setDeleteState({ open: true, mode: "soft" })}
              disabled={target.id === actor?.id}
            >
              Delete
            </Button>
          </div>
        ) : null}
      </div>

      {/* Tabs */}
      <div className="no-scrollbar mt-5 flex items-center gap-1 overflow-x-auto border-b border-separator pb-0">
        {TABS.map((item) => {
          const active = tab === item.key;
          const count = tabCounts[item.key];
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={cn(
                "press relative shrink-0 rounded-t-[10px] px-3 py-2.5 text-[13px] font-semibold transition-colors",
                active ? "text-accent" : "text-muted hover:text-primary",
              )}
            >
              {item.label}
              {count != null ? (
                <span className={cn("ml-1.5 text-[11px] font-semibold tabular", active ? "text-accent" : "text-faint")}>
                  {count}
                </span>
              ) : null}
              {active ? <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" /> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        {loading && !detail ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-[18px]" />
            ))}
          </div>
        ) : !detail || !target || !usage ? null : tab === "overview" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label="Documents" value={usage.documents} hint={`${usage.pages} pages · ${usage.chunks} chunks`} />
              <StatTile
                label="Storage used"
                value={formatBytes(usage.storage_used_bytes)}
                hint={`${usage.storage_usage_pct}% of ${formatBytes(usage.storage_quota_bytes)}`}
              />
              <StatTile label="Conversations" value={usage.conversations} hint={`${usage.messages} messages`} />
              <StatTile label="Saved notes" value={usage.saved_notes} hint={`${usage.collections} collections`} />
              <StatTile label="Quizzes" value={usage.quizzes_completed} hint={`${usage.quizzes_total} total attempts`} />
              <StatTile label="Avg quiz score" value={`${usage.avg_quiz_score}%`} hint="Completed quizzes" />
              <StatTile label="Active sessions" value={usage.active_sessions} hint="Signed-in devices" />
              <StatTile
                label="Email verified"
                value={target.email_verified ? "Yes" : "No"}
                hint={target.force_password_reset ? "Password reset required" : "No reset pending"}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
                <h2 className="text-[15px] font-semibold text-primary">Profile & account</h2>
                <dl className="mt-3 space-y-2.5 text-[13px]">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">User ID</dt>
                    <dd className="truncate font-mono text-[11.5px] text-primary">{target.id}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Created</dt>
                    <dd className="font-medium text-primary">{formatDateTime(target.created_at)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Last login</dt>
                    <dd className="font-medium text-primary">
                      {target.last_login_at ? formatDateTime(target.last_login_at) : "Never"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Last active</dt>
                    <dd className="font-medium text-primary">
                      {target.last_active_at ? formatRelative(target.last_active_at) : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Daily chat limit</dt>
                    <dd className="font-medium text-primary">
                      {target.daily_chat_limit != null ? target.daily_chat_limit : "Plan default"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Daily quiz limit</dt>
                    <dd className="font-medium text-primary">
                      {target.daily_quiz_limit != null ? target.daily_quiz_limit : "Plan default"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Max file override</dt>
                    <dd className="font-medium text-primary">
                      {target.max_file_mb_override != null ? `${target.max_file_mb_override} MB` : "Default"}
                    </dd>
                  </div>
                  {target.suspended_reason ? (
                    <div className="rounded-[12px] bg-warning-soft p-3">
                      <dt className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-warning">
                        Suspension reason
                      </dt>
                      <dd className="mt-1 text-primary">{target.suspended_reason}</dd>
                      {target.suspended_at ? (
                        <dd className="mt-1 text-[12px] text-muted">Suspended {formatDateTime(target.suspended_at)}</dd>
                      ) : null}
                    </div>
                  ) : null}
                  {target.deleted_at ? (
                    <div className="rounded-[12px] bg-danger-soft p-3">
                      <dt className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-danger">Deleted</dt>
                      <dd className="mt-1 text-primary">{formatDateTime(target.deleted_at)}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
                <h2 className="text-[15px] font-semibold text-primary">Storage & recent activity</h2>
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="text-muted">Storage used</span>
                    <span className="font-semibold tabular text-primary">{usage.storage_usage_pct}%</span>
                  </div>
                  <ProgressBar
                    value={usage.storage_usage_pct}
                    tone={usage.storage_usage_pct >= 90 ? "danger" : usage.storage_usage_pct >= 75 ? "warning" : "accent"}
                  />
                  <p className="mt-1.5 text-[12px] tabular text-faint">
                    {formatBytes(usage.storage_used_bytes)} of {formatBytes(usage.storage_quota_bytes)}
                  </p>
                </div>
                <div className="mt-4 border-t border-separator pt-3">
                  <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-faint">
                    Recent audit history
                  </h3>
                  {detail.recent_audit_logs.length === 0 ? (
                    <p className="text-[13px] text-muted">No audit entries for this account yet.</p>
                  ) : (
                    <div className="divide-y divide-separator">
                      {detail.recent_audit_logs.slice(0, 5).map((log) => (
                        <button
                          key={log.id}
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="flex w-full items-center justify-between gap-3 py-2 text-left hover:opacity-80"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold text-primary">{log.action}</span>
                            <span className="block truncate text-[11.5px] text-muted">{log.actor_email || "System"}</span>
                          </span>
                          <span className="shrink-0 text-[11.5px] tabular text-faint">{formatRelative(log.created_at)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        ) : tab === "sessions" ? (
          <section className="overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            {sessions.length === 0 ? (
              <EmptyState icon={<LogOut />} title="No active sessions" description="This user isn't signed in on any device." />
            ) : (
              <div className="divide-y divide-separator">
                {sessions.map((session) => (
                  <div key={session.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-primary">{session.device_label}</p>
                      <p className="truncate text-[12px] text-muted">
                        {session.ip_address || "Unknown IP"} · last used {formatRelative(session.last_used_at)}
                      </p>
                      <p className="text-[11.5px] text-faint">Expires {formatDateTime(session.expires_at)}</p>
                    </div>
                    <Button variant="danger-soft" size="sm" onClick={() => void doRevokeOne(session.id)}>
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : tab === "audit" ? (
          <section className="overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            {auditLogs.length === 0 ? (
              <EmptyState icon={<ScrollText />} title="No audit history" description="Admin actions affecting this user will appear here." />
            ) : (
              <div className="divide-y divide-separator">
                {auditLogs.map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setSelectedLog(log)}
                    className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-secondary/50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-fill text-muted">
                      <ScrollText className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-primary">{log.action}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {log.actor_email || "System"} · {log.target_type}
                        {log.target_id ? ` · ${log.target_id}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11.5px] tabular text-faint">{formatDateTime(log.created_at)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-[20px] bg-surface p-6 shadow-card dark:border dark:border-white/[0.06]">
            <EmptyState
              compact
              icon={
                tab === "documents" ? (
                  <FileText />
                ) : tab === "collections" ? (
                  <FolderOpen />
                ) : tab === "conversations" ? (
                  <MessageSquareText />
                ) : (
                  <FileText />
                )
              }
              title={`${TABS.find((item) => item.key === tab)?.label}: ${tabCounts[tab] ?? 0}`}
              description={
                tab === "documents"
                  ? `${usage.pages} pages and ${usage.chunks} indexed chunks across ${usage.documents} documents. Document-level inspection is available from Admin Content.`
                  : `This account has ${tabCounts[tab] ?? 0} in this category. Detailed per-user content inspection is available from the Admin Content console.`
              }
            />
          </section>
        )}
      </div>

      {/* Dialogs */}
      {target ? (
        <UserFormSheet
          open={editOpen}
          onClose={() => setEditOpen(false)}
          mode="edit"
          user={target}
          actorRole={actorRole}
          onSaved={load}
        />
      ) : null}

      <PromptDialog
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title="Suspend user"
        description={target ? `Suspend ${target.email}? They'll be signed out everywhere.` : undefined}
        label="Reason"
        initialValue=""
        placeholder="e.g. Terms of service violation"
        confirmLabel="Suspend"
        maxLength={500}
        onSubmit={async (reason) => {
          if (!target) return;
          await api.admin.users.suspend(target.id, reason);
          toast.success("User suspended");
          setSuspendOpen(false);
          await load();
        }}
      />

      <ConfirmDialog
        open={activateOpen}
        onClose={() => setActivateOpen(false)}
        title="Activate this account?"
        description={target ? `${target.email} will be able to sign in again.` : undefined}
        confirmLabel="Activate"
        tone="primary"
        onConfirm={doActivate}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Generate a reset link?"
        description={target ? `Create a single-use password reset link for ${target.email}.` : undefined}
        confirmLabel="Generate link"
        tone="primary"
        onConfirm={doReset}
      />

      <Sheet
        open={Boolean(resetLink)}
        onClose={() => setResetLink(null)}
        title="Password reset link"
        description={target ? `Share this single-use link with ${target.email}.` : undefined}
        size="md"
        footer={<Button onClick={() => setResetLink(null)}>Done</Button>}
      >
        {resetLink ? (
          <div className="space-y-3.5">
            <div className="rounded-[14px] border border-separator bg-secondary/70 p-3">
              <code className="block select-all break-all font-mono text-[12px] leading-relaxed text-primary">
                {resetLink.url}
              </code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void copyLink()}
                leftIcon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              >
                {copied ? "Copied" : "Copy link"}
              </Button>
              <Badge tone="gray">Expires in {resetLink.expires} minutes</Badge>
            </div>
          </div>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        title="Revoke all sessions?"
        description={target ? `${target.email} will be signed out of every device.` : undefined}
        confirmLabel="Revoke sessions"
        onConfirm={doRevokeAll}
      />

      <ConfirmDialog
        open={impersonateOpen}
        onClose={() => setImpersonateOpen(false)}
        title="Impersonate this user?"
        description={
          target
            ? `You'll browse the workspace as ${target.email} for up to 15 minutes. This action is audited.`
            : undefined
        }
        confirmLabel="Start impersonation"
        tone="primary"
        onConfirm={doImpersonate}
      />

      <ReauthConfirmDialog
        open={deleteState.open}
        onClose={() => setDeleteState((prev) => ({ ...prev, open: false }))}
        title={deleteState.mode === "hard" ? "Permanently delete user?" : "Soft-delete user?"}
        description={
          target
            ? deleteState.mode === "hard"
              ? `${target.email} and all of their documents, chats, and stored files will be permanently removed.`
              : `${target.email} will be marked deleted and immediately signed out. Their data and files are kept.`
            : undefined
        }
        confirmLabel={deleteState.mode === "hard" ? "Delete permanently" : "Soft delete"}
        onConfirm={async (password) => {
          if (!target) return;
          const result = await api.admin.users.remove(target.id, { password }, deleteState.mode);
          toast.success(
            result.mode === "hard" ? "User permanently deleted" : "User soft-deleted",
            result.mode === "hard"
              ? `${result.deleted_files ?? 0} stored file${result.deleted_files === 1 ? "" : "s"} removed.`
              : "Sessions revoked. Data retained.",
          );
          setDeleteState({ open: false, mode: "soft" });
          if (result.mode === "hard") router.push("/admin/users");
          else await load();
        }}
      >
        <div className="mb-1">
          <SegmentedControl
            fullWidth
            size="md"
            ariaLabel="Delete mode"
            value={deleteState.mode}
            onChange={(mode) => setDeleteState({ open: true, mode })}
            options={[
              { value: "soft", label: "Soft delete" },
              { value: "hard", label: "Hard delete" },
            ]}
          />
        </div>
      </ReauthConfirmDialog>

      <AuditDiffSheet open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)} log={selectedLog} />
    </div>
  );
}

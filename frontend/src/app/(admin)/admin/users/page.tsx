"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  LogOut,
  Pencil,
  SlidersHorizontal,
  UserPlus,
  Users,
  UserCog,
} from "lucide-react";
import { api, triggerBlobDownload, type AdminUserListParams } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatDateTime, formatRelative, initials } from "@/lib/format";
import type { AdminUserRow, Role } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";
import { ActionMenu, type MenuItemDef } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, PromptDialog, Sheet } from "@/components/ui/sheet";
import { SegmentedControl } from "@/components/ui/segmented";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import { DataTable, type DataTableColumn } from "@/components/admin/data-table";
import { FilterBar, type FilterGroup } from "@/components/admin/filter-bar";
import { UserFormSheet } from "@/components/admin/user-form-sheet";
import { ReauthConfirmDialog } from "@/components/admin/reauth-confirm-dialog";

const ROLE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "user", label: "User" },
  { value: "moderator", label: "Moderator" },
  { value: "admin", label: "Admin" },
  { value: "super_admin", label: "Super admin" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "pending_verification", label: "Pending" },
  { value: "deleted", label: "Deleted" },
];

const PLAN_OPTIONS = [
  { value: "all", label: "All" },
  { value: "free", label: "Free" },
  { value: "pro", label: "Pro" },
  { value: "enterprise", label: "Enterprise" },
];

const SORT_OPTIONS: Array<{ value: NonNullable<AdminUserListParams["sort"]>; label: string }> = [
  { value: "created_desc", label: "Newest first" },
  { value: "created_asc", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "email", label: "Email A–Z" },
  { value: "last_login", label: "Last login" },
  { value: "storage", label: "Storage usage" },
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

const PLAN_TONE: Record<string, "gray" | "indigo" | "accent"> = {
  free: "gray",
  pro: "indigo",
  enterprise: "accent",
};

const PAGE_SIZE = 25;

type BulkAction = "suspend" | "activate" | "change_plan" | "adjust_quota" | "soft_delete";

const BULK_TITLES: Record<BulkAction, string> = {
  suspend: "Suspend selected users",
  activate: "Activate selected users",
  change_plan: "Change plan for selected users",
  adjust_quota: "Adjust storage quota",
  soft_delete: "Soft-delete selected users",
};

function roleLabel(role: Role): string {
  return role === "super_admin" ? "super admin" : role;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const { user: actor, refreshUser } = useAuth();
  const { toast } = useToast();
  const actorRole = actor?.role ?? "user";
  const isSuperAdmin = actorRole === "super_admin";
  const canMutate = actorRole === "admin" || actorRole === "super_admin";

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [sort, setSort] = useState<NonNullable<AdminUserListParams["sort"]>>("created_desc");
  const [offset, setOffset] = useState(0);

  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [formUser, setFormUser] = useState<AdminUserRow | null>(null);

  const [suspendTarget, setSuspendTarget] = useState<AdminUserRow | null>(null);
  const [resetConfirm, setResetConfirm] = useState<AdminUserRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminUserRow | null>(null);
  const [impersonateTarget, setImpersonateTarget] = useState<AdminUserRow | null>(null);
  const [activateTarget, setActivateTarget] = useState<AdminUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ user: AdminUserRow; mode: "soft" | "hard" } | null>(null);

  const [resetLink, setResetLink] = useState<{
    user: AdminUserRow;
    url: string;
    token: string;
    expires: number;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkPlan, setBulkPlan] = useState("pro");
  const [bulkQuotaMb, setBulkQuotaMb] = useState("500");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Initialize filters from query string (e.g. /admin/users?status=suspended).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const role = params.get("role");
    const status = params.get("status");
    const plan = params.get("plan");
    const q = params.get("search");
    if (role) setRoleFilter(role);
    if (status) setStatusFilter(status);
    if (plan) setPlanFilter(plan);
    if (q) setSearch(q);
  }, []);

  const queryParams = useMemo<AdminUserListParams>(
    () => ({
      search: search || undefined,
      role: roleFilter === "all" ? undefined : roleFilter,
      status: statusFilter === "all" ? undefined : statusFilter,
      plan_tier: planFilter === "all" ? undefined : planFilter,
      created_from: createdFrom || undefined,
      created_to: createdTo || undefined,
      sort,
      limit: PAGE_SIZE,
      offset,
    }),
    [search, roleFilter, statusFilter, planFilter, createdFrom, createdTo, sort, offset],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.admin.users.list(queryParams);
      setRows(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [queryParams]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetPaging = () => setOffset(0);

  const filterGroups: FilterGroup[] = [
    { key: "role", label: "Role", value: roleFilter, options: ROLE_OPTIONS, onChange: (value) => { setRoleFilter(value); resetPaging(); } },
    { key: "status", label: "Status", value: statusFilter, options: STATUS_OPTIONS, onChange: (value) => { setStatusFilter(value); resetPaging(); } },
    { key: "plan", label: "Plan", value: planFilter, options: PLAN_OPTIONS, onChange: (value) => { setPlanFilter(value); resetPaging(); } },
  ];

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await api.admin.users.export(
        { ...queryParams, limit: undefined, offset: undefined },
        "csv",
      );
      triggerBlobDownload(blob, filename || "pdfchat-users.csv");
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const canManageRow = (row: AdminUserRow): boolean => {
    if (!canMutate) return false;
    if (actorRole === "super_admin") return true;
    if (actorRole === "admin") return !["admin", "super_admin"].includes(row.role);
    return false;
  };

  const openCreate = () => {
    setFormMode("create");
    setFormUser(null);
    setFormOpen(true);
  };

  const openEdit = (user: AdminUserRow) => {
    setFormMode("edit");
    setFormUser(user);
    setFormOpen(true);
  };

  const doActivate = async (user: AdminUserRow) => {
    try {
      await api.admin.users.activate(user.id);
      toast.success("User activated", `${user.email} can sign in again.`);
      await load();
    } catch (err) {
      toast.error("Couldn't activate user", errorMessage(err));
    }
  };

  const doResetPassword = async (user: AdminUserRow) => {
    try {
      const result = await api.admin.users.resetPassword(user.id, false);
      setResetConfirm(null);
      setResetLink({ user, url: result.reset_url, token: result.reset_token, expires: result.expires_in_minutes });
    } catch (err) {
      toast.error("Couldn't create reset link", errorMessage(err));
    }
  };

  const doRevokeSessions = async (user: AdminUserRow) => {
    try {
      const result = await api.admin.users.revokeSessions(user.id);
      setRevokeTarget(null);
      toast.success("Sessions revoked", `${result.revoked} active session${result.revoked === 1 ? "" : "s"} signed out.`);
      await load();
    } catch (err) {
      toast.error("Couldn't revoke sessions", errorMessage(err));
    }
  };

  const doImpersonate = async (user: AdminUserRow) => {
    try {
      await api.admin.users.impersonate(user.id);
      setImpersonateTarget(null);
      await refreshUser();
      toast.info("Impersonation started", `You are now viewing as ${user.email}.`);
      router.push("/dashboard");
    } catch (err) {
      toast.error("Couldn't impersonate user", errorMessage(err));
    }
  };

  const copyResetLink = async () => {
    if (!resetLink) return;
    try {
      await navigator.clipboard.writeText(resetLink.url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy", "Select the link and copy it manually.");
    }
  };

  const openBulk = (action: BulkAction) => {
    setBulkReason("");
    setBulkPlan("pro");
    setBulkQuotaMb("500");
    setBulkAction(action);
  };

  const submitBulk = async () => {
    if (!bulkAction || bulkBusy) return;
    if (bulkAction === "suspend" && bulkReason.trim().length < 2) {
      toast.error("Reason required", "Add a short reason before suspending accounts.");
      return;
    }
    const quotaValue = Number(bulkQuotaMb);
    if (bulkAction === "adjust_quota" && (!Number.isFinite(quotaValue) || quotaValue < 0)) {
      toast.error("Invalid quota", "Enter a non-negative number of megabytes.");
      return;
    }
    setBulkBusy(true);
    try {
      const result = await api.admin.users.bulk({
        action: bulkAction,
        user_ids: Array.from(selectedIds),
        reason: bulkAction === "suspend" ? bulkReason.trim() : undefined,
        plan_tier: bulkAction === "change_plan" ? bulkPlan : undefined,
        storage_quota_bytes:
          bulkAction === "adjust_quota" ? Math.round(quotaValue * 1024 * 1024) : undefined,
      });
      setBulkAction(null);
      setSelectedIds(new Set());
      const updated = result.updated.length;
      const skipped = result.skipped.length;
      toast.success(
        "Bulk action complete",
        `${updated} user${updated === 1 ? "" : "s"} updated${skipped ? `, ${skipped} skipped` : ""}.`,
      );
      await load();
    } catch (err) {
      toast.error("Bulk action failed", errorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  };

  const rowMenuItems = (row: AdminUserRow): MenuItemDef[] => {
    const items: MenuItemDef[] = [
      { label: "View details", icon: Eye, onClick: () => router.push(`/admin/users/${row.id}`) },
    ];
    if (canManageRow(row)) {
      items.push(
        { label: "Edit user", icon: Pencil, onClick: () => openEdit(row) },
        { label: "Plan & quota", icon: SlidersHorizontal, onClick: () => openEdit(row) },
      );
      if (row.status === "suspended") {
        items.push({ label: "Activate", icon: CheckCircle2, onClick: () => setActivateTarget(row) });
      } else if (row.status === "active") {
        items.push({
          label: "Suspend",
          icon: Ban,
          tone: "danger",
          onClick: () => setSuspendTarget(row),
          disabled: row.id === actor?.id,
        });
      }
      items.push(
        { label: "Reset password", icon: KeyRound, onClick: () => setResetConfirm(row) },
        { label: "Revoke sessions", icon: LogOut, onClick: () => setRevokeTarget(row) },
      );
      if (
        isSuperAdmin &&
        row.id !== actor?.id &&
        row.status === "active" &&
        !["admin", "super_admin"].includes(row.role)
      ) {
        items.push({
          label: "Impersonate",
          icon: UserCog,
          separatorBefore: true,
          onClick: () => setImpersonateTarget(row),
        });
      }
      items.push({
        label: "Delete",
        icon: Ban,
        tone: "danger",
        separatorBefore: true,
        disabled: row.id === actor?.id,
        onClick: () => setDeleteTarget({ user: row, mode: "soft" }),
      });
    }
    return items;
  };

  const columns: DataTableColumn<AdminUserRow>[] = useMemo(
    () => [
      {
        key: "user",
        header: "User",
        sortKey: "name",
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">
              {row.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.avatar_url} alt="" className="size-9 rounded-full object-cover" />
              ) : (
                initials(row.full_name || row.email)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-primary">{row.full_name}</p>
              <p className="truncate text-[12px] text-muted">{row.email}</p>
            </div>
          </div>
        ),
      },
      {
        key: "role",
        header: "Role",
        cell: (row) => <Badge tone={ROLE_TONE[row.role]}>{roleLabel(row.role)}</Badge>,
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => (
          <div className="flex flex-col items-start gap-1">
            <Badge tone={STATUS_TONE[row.status] ?? "gray"}>{row.status.replace("_", " ")}</Badge>
            {row.status === "suspended" && row.suspended_reason ? (
              <span className="max-w-[180px] truncate text-[11px] text-faint" title={row.suspended_reason}>
                {row.suspended_reason}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: "plan",
        header: "Plan",
        cell: (row) => <Badge tone={PLAN_TONE[row.plan_tier] ?? "gray"}>{row.plan_tier}</Badge>,
      },
      {
        key: "storage",
        header: "Storage",
        sortKey: "storage",
        cell: (row) => (
          <div className="w-[140px]">
            <div className="flex items-center justify-between gap-2 text-[11.5px] tabular">
              <span className="font-medium text-primary">{formatBytes(row.storage_used_bytes)}</span>
              <span className="text-faint">/ {formatBytes(row.storage_quota_bytes)}</span>
            </div>
            <ProgressBar
              value={row.storage_usage_pct}
              tone={row.storage_usage_pct >= 90 ? "danger" : row.storage_usage_pct >= 75 ? "warning" : "accent"}
              className="mt-1 h-1"
            />
          </div>
        ),
      },
      {
        key: "documents",
        header: "Docs",
        cell: (row) => <span className="tabular text-[13px] text-primary">{row.documents_count}</span>,
      },
      {
        key: "last_login",
        header: "Last login",
        sortKey: "last_login",
        cell: (row) => (
          <span className="text-[12.5px] text-muted" title={formatDateTime(row.last_login_at)}>
            {row.last_login_at ? formatRelative(row.last_login_at) : "Never"}
          </span>
        ),
      },
      {
        key: "created",
        header: "Joined",
        sortKey: "created_desc",
        cell: (row) => (
          <span className="text-[12.5px] text-muted" title={formatDateTime(row.created_at)}>
            {formatRelative(row.created_at)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">Users</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Search, manage roles, plans, storage quotas, and account status.
          </p>
        </div>
        {canMutate ? (
          <Button onClick={openCreate} leftIcon={<UserPlus className="size-4" />}>
            Create user
          </Button>
        ) : null}
      </div>

      <FilterBar
        className="mt-5"
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          resetPaging();
        }}
        searchPlaceholder="Search by name, email, or user ID…"
        filters={filterGroups}
        dateRange={{
          from: createdFrom,
          to: createdTo,
          onChange: (from, to) => {
            setCreatedFrom(from);
            setCreatedTo(to);
            resetPaging();
          },
        }}
        onExport={handleExport}
        exporting={exporting}
        actions={
          <select
            aria-label="Sort users"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as NonNullable<AdminUserListParams["sort"]>);
              resetPaging();
            }}
            className="h-8 rounded-[10px] border border-separator bg-secondary px-2 text-[12.5px] font-medium text-primary"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
      />

      <div className="mt-4">
        <DataTable
          rows={rows}
          columns={columns}
          keyOf={(row) => row.id}
          loading={loading}
          error={error}
          total={total}
          limit={PAGE_SIZE}
          offset={offset}
          onPageChange={setOffset}
          sort={sort}
          onSortChange={(next) => {
            setSort(next as NonNullable<AdminUserListParams["sort"]>);
            resetPaging();
          }}
          selectedIds={canMutate ? selectedIds : undefined}
          onSelectionChange={
            canMutate
              ? (ids) => {
                  const manageable = new Set(
                    rows.filter((row) => canManageRow(row) && row.id !== actor?.id).map((row) => row.id),
                  );
                  setSelectedIds(new Set(Array.from(ids).filter((id) => manageable.has(id))));
                }
              : undefined
          }
          bulkActions={
            <>
              {selectedIds.size > 0 ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => openBulk("activate")}>
                    Activate
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openBulk("suspend")}>
                    Suspend
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openBulk("change_plan")}>
                    Change plan
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openBulk("adjust_quota")}>
                    Quota
                  </Button>
                  <Button size="sm" variant="danger-soft" onClick={() => openBulk("soft_delete")}>
                    Soft delete
                  </Button>
                </>
              ) : null}
            </>
          }
          onRowClick={(row) => router.push(`/admin/users/${row.id}`)}
          rowActions={(row) => <ActionMenu items={rowMenuItems(row)} width={220} />}
          emptyIcon={<Users />}
          emptyTitle="No users match these filters"
          emptyDescription="Try clearing the search or filters, or create a new account."
          emptyAction={
            canMutate ? (
              <Button size="sm" onClick={openCreate} leftIcon={<UserPlus className="size-3.5" />}>
                Create user
              </Button>
            ) : undefined
          }
          renderMobileCard={(row) => (
            <div
              className={cn(
                "rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]",
                selectedIds.has(row.id) && "ring-1 ring-accent/50",
              )}
            >
              <div className="flex items-start gap-3">
                {canMutate && canManageRow(row) && row.id !== actor?.id ? (
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.full_name}`}
                    checked={selectedIds.has(row.id)}
                    onChange={(event) => {
                      const next = new Set(selectedIds);
                      if (event.target.checked) next.add(row.id);
                      else next.delete(row.id);
                      setSelectedIds(next);
                    }}
                    onClick={(event) => event.stopPropagation()}
                    className="mt-1 size-[16px] shrink-0 accent-[var(--accent)]"
                  />
                ) : null}
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent">
                  {row.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.avatar_url} alt="" className="size-10 rounded-full object-cover" />
                  ) : (
                    initials(row.full_name || row.email)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-primary">{row.full_name}</p>
                      <p className="truncate text-[12.5px] text-muted">{row.email}</p>
                    </div>
                    <ActionMenu items={rowMenuItems(row)} width={220} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={ROLE_TONE[row.role]}>{roleLabel(row.role)}</Badge>
                    <Badge tone={STATUS_TONE[row.status] ?? "gray"}>{row.status.replace("_", " ")}</Badge>
                    <Badge tone={PLAN_TONE[row.plan_tier] ?? "gray"}>{row.plan_tier}</Badge>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11.5px] tabular text-muted">
                      <span>{formatBytes(row.storage_used_bytes)}</span>
                      <span>{formatBytes(row.storage_quota_bytes)}</span>
                    </div>
                    <ProgressBar value={row.storage_usage_pct} className="mt-1 h-1" />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11.5px] text-faint">
                    <span>{row.documents_count} docs</span>
                    <span>{row.last_login_at ? `Last login ${formatRelative(row.last_login_at)}` : "Never signed in"}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        />
      </div>

      {/* Create / edit */}
      <UserFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        mode={formMode}
        user={formUser}
        actorRole={actorRole}
        onSaved={load}
      />

      {/* Suspend */}
      <PromptDialog
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title="Suspend user"
        description={
          suspendTarget
            ? `Suspend ${suspendTarget.email}? They'll be signed out everywhere and blocked from signing in.`
            : undefined
        }
        label="Reason"
        initialValue=""
        placeholder="e.g. Terms of service violation"
        confirmLabel="Suspend"
        maxLength={500}
        onSubmit={async (reason) => {
          if (!suspendTarget) return;
          await api.admin.users.suspend(suspendTarget.id, reason);
          toast.success("User suspended", `${suspendTarget.email} has been suspended.`);
          setSuspendTarget(null);
          await load();
        }}
      />

      {/* Activate */}
      <ConfirmDialog
        open={Boolean(activateTarget)}
        onClose={() => setActivateTarget(null)}
        title="Activate this account?"
        description={activateTarget ? `${activateTarget.email} will be able to sign in again.` : undefined}
        confirmLabel="Activate"
        tone="primary"
        onConfirm={async () => {
          if (activateTarget) await doActivate(activateTarget);
          setActivateTarget(null);
        }}
      />

      {/* Reset password confirm */}
      <ConfirmDialog
        open={Boolean(resetConfirm)}
        onClose={() => setResetConfirm(null)}
        title="Generate a reset link?"
        description={
          resetConfirm
            ? `Create a single-use password reset link for ${resetConfirm.email}. Older unused links are invalidated.`
            : undefined
        }
        confirmLabel="Generate link"
        tone="primary"
        onConfirm={async () => {
          if (resetConfirm) await doResetPassword(resetConfirm);
        }}
      />

      {/* Reset link display */}
      <Sheet
        open={Boolean(resetLink)}
        onClose={() => setResetLink(null)}
        title="Password reset link"
        description={resetLink ? `Share this single-use link with ${resetLink.user.email}.` : undefined}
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
                onClick={() => void copyResetLink()}
                leftIcon={linkCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              >
                {linkCopied ? "Copied" : "Copy link"}
              </Button>
              <Badge tone="gray">Expires in {resetLink.expires} minutes</Badge>
              <Badge tone="gray">Single use</Badge>
            </div>
          </div>
        ) : null}
      </Sheet>

      {/* Revoke sessions */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke all sessions?"
        description={
          revokeTarget
            ? `${revokeTarget.email} will be signed out of every device immediately.`
            : undefined
        }
        confirmLabel="Revoke sessions"
        onConfirm={async () => {
          if (revokeTarget) await doRevokeSessions(revokeTarget);
        }}
      />

      {/* Impersonate */}
      <ConfirmDialog
        open={Boolean(impersonateTarget)}
        onClose={() => setImpersonateTarget(null)}
        title="Impersonate this user?"
        description={
          impersonateTarget
            ? `You'll browse the workspace as ${impersonateTarget.email} for up to 15 minutes. This action is audited and password/account deletion are blocked.`
            : undefined
        }
        confirmLabel="Start impersonation"
        tone="primary"
        onConfirm={async () => {
          if (impersonateTarget) await doImpersonate(impersonateTarget);
        }}
      />

      {/* Delete with re-auth */}
      <ReauthConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.mode === "hard" ? "Permanently delete user?" : "Soft-delete user?"}
        description={
          deleteTarget
            ? deleteTarget.mode === "hard"
              ? `${deleteTarget.user.email} and all of their documents, chats, and stored files will be permanently removed.`
              : `${deleteTarget.user.email} will be marked deleted and immediately signed out. Their data and files are kept.`
            : undefined
        }
        confirmLabel={deleteTarget?.mode === "hard" ? "Delete permanently" : "Soft delete"}
        mode="password"
        onConfirm={async (password) => {
          if (!deleteTarget) return;
          const result = await api.admin.users.remove(deleteTarget.user.id, { password }, deleteTarget.mode);
          toast.success(
            result.mode === "hard" ? "User permanently deleted" : "User soft-deleted",
            result.mode === "hard"
              ? `${result.deleted_files ?? 0} stored file${result.deleted_files === 1 ? "" : "s"} removed.`
              : "Sessions revoked. Data retained.",
          );
          setDeleteTarget(null);
          await load();
        }}
      >
        {deleteTarget ? (
          <div className="mb-1">
            <SegmentedControl
              fullWidth
              size="md"
              ariaLabel="Delete mode"
              value={deleteTarget.mode}
              onChange={(mode) => setDeleteTarget({ ...deleteTarget, mode })}
              options={[
                { value: "soft", label: "Soft delete" },
                { value: "hard", label: "Hard delete" },
              ]}
            />
          </div>
        ) : null}
      </ReauthConfirmDialog>

      {/* Bulk action sheet */}
      <Sheet
        open={Boolean(bulkAction)}
        onClose={() => !bulkBusy && setBulkAction(null)}
        title={bulkAction ? BULK_TITLES[bulkAction] : ""}
        description={`${selectedIds.size} selected user${selectedIds.size === 1 ? "" : "s"}.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkAction(null)} disabled={bulkBusy}>
              Cancel
            </Button>
            <Button
              variant={bulkAction === "soft_delete" || bulkAction === "suspend" ? "danger" : "primary"}
              onClick={() => void submitBulk()}
              loading={bulkBusy}
            >
              Confirm
            </Button>
          </>
        }
      >
        {bulkAction ? (
          <div className="space-y-3.5">
            {bulkAction === "suspend" ? (
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">Reason</span>
                <textarea
                  className="input-base min-h-[90px] resize-y text-[13.5px]"
                  value={bulkReason}
                  onChange={(event) => setBulkReason(event.target.value)}
                  placeholder="Why are these accounts being suspended?"
                  maxLength={500}
                />
              </label>
            ) : null}
            {bulkAction === "change_plan" ? (
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">New plan</span>
                <select
                  className="input-base h-10 rounded-[11px] text-[14px]"
                  value={bulkPlan}
                  onChange={(event) => setBulkPlan(event.target.value)}
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </label>
            ) : null}
            {bulkAction === "adjust_quota" ? (
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">Storage quota (MB)</span>
                <input
                  type="number"
                  min={0}
                  className="input-base h-10 rounded-[11px] text-[14px] tabular"
                  value={bulkQuotaMb}
                  onChange={(event) => setBulkQuotaMb(event.target.value)}
                />
              </label>
            ) : null}
            {bulkAction === "soft_delete" ? (
              <p className="rounded-[12px] bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-danger">
                Selected users will be marked deleted and signed out everywhere. Data and files are retained.
              </p>
            ) : null}
            {bulkAction === "activate" ? (
              <p className="text-[13px] leading-relaxed text-muted">
                Suspended users will regain access immediately. Deleted accounts are skipped.
              </p>
            ) : null}
          </div>
        ) : null}
      </Sheet>

    </div>
  );
}

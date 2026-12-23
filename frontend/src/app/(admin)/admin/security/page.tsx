"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, MonitorSmartphone, ScrollText, ShieldCheck } from "lucide-react";
import { api, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatDateTime, formatRelative } from "@/lib/format";
import type { AdminSessionRow, AuditLogOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { AuditDiffSheet } from "@/components/admin/audit-diff-sheet";
import { DataTable, type DataTableColumn } from "@/components/admin/data-table";
import { FilterBar, type FilterGroup } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/status-badge";

type TabKey = "sessions" | "audit";

const PAGE_SIZE = 25;

const TARGET_TYPE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "user", label: "User" },
  { value: "session", label: "Session" },
];

export default function AdminSecurityPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<TabKey>("sessions");

  // Sessions state
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionOffset, setSessionOffset] = useState(0);
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminSessionRow | null>(null);

  // Audit state
  const [auditSearch, setAuditSearch] = useState("");
  const [auditTargetType, setAuditTargetType] = useState("all");
  const [auditFrom, setAuditFrom] = useState("");
  const [auditTo, setAuditTo] = useState("");
  const [auditOffset, setAuditOffset] = useState(0);
  const [logs, setLogs] = useState<AuditLogOut[]>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLogOut | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "audit") setTab("audit");
  }, []);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const data = await api.admin.sessions.list({
        search: sessionSearch || undefined,
        limit: PAGE_SIZE,
        offset: sessionOffset,
      });
      setSessions(data.items);
      setSessionTotal(data.total);
    } catch (err) {
      setSessionsError(errorMessage(err));
    } finally {
      setSessionsLoading(false);
    }
  }, [sessionSearch, sessionOffset]);

  useEffect(() => {
    if (tab === "sessions") void loadSessions();
  }, [tab, loadSessions]);

  const auditParams = useMemo(
    () => ({
      search: auditSearch || undefined,
      target_type: auditTargetType === "all" ? undefined : auditTargetType,
      date_from: auditFrom || undefined,
      date_to: auditTo || undefined,
      limit: PAGE_SIZE,
      offset: auditOffset,
    }),
    [auditSearch, auditTargetType, auditFrom, auditTo, auditOffset],
  );

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const data = await api.admin.auditLogs.list(auditParams);
      setLogs(data.items);
      setLogTotal(data.total);
    } catch (err) {
      setLogsError(errorMessage(err));
    } finally {
      setLogsLoading(false);
    }
  }, [auditParams]);

  useEffect(() => {
    if (tab === "audit") void loadLogs();
  }, [tab, loadLogs]);

  const doRevoke = async () => {
    if (!revokeTarget) return;
    try {
      const result = await api.admin.sessions.revoke(revokeTarget.id);
      toast.success(
        result.revoked ? "Session revoked" : "Session already inactive",
        result.signed_out ? "You signed out your current session." : `${revokeTarget.user_email} was signed out on that device.`,
      );
      setRevokeTarget(null);
      await loadSessions();
    } catch (err) {
      toast.error("Couldn't revoke session", errorMessage(err));
    }
  };

  const exportLogs = async (format: "csv" | "json") => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await api.admin.auditLogs.export(
        { ...auditParams, limit: undefined, offset: undefined },
        format,
      );
      triggerBlobDownload(blob, filename || `pdfchat-audit-logs.${format}`);
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const sessionColumns: DataTableColumn<AdminSessionRow>[] = [
    {
      key: "user",
      header: "User",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold text-primary">{row.user_full_name}</p>
          <p className="truncate text-[12px] text-muted">{row.user_email}</p>
        </div>
      ),
    },
    {
      key: "device",
      header: "Device",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] text-primary">{row.device_label}</p>
          <p className="truncate text-[11.5px] text-faint">{row.ip_address || "Unknown IP"}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      cell: (row) => <Badge tone={row.user_role === "user" ? "gray" : "indigo"}>{row.user_role.replace("_", " ")}</Badge>,
    },
    {
      key: "last_used",
      header: "Last used",
      cell: (row) => (
        <span className="text-[12.5px] text-muted" title={formatDateTime(row.last_used_at)}>
          {formatRelative(row.last_used_at)}
        </span>
      ),
    },
    {
      key: "expires",
      header: "Expires",
      cell: (row) => <span className="text-[12.5px] text-muted">{formatDateTime(row.expires_at)}</span>,
    },
  ];

  const auditColumns: DataTableColumn<AuditLogOut>[] = [
    {
      key: "time",
      header: "Time",
      cell: (row) => (
        <span className="whitespace-nowrap text-[12.5px] text-muted" title={formatDateTime(row.created_at)}>
          {formatDateTime(row.created_at)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      cell: (row) => <span className="text-[13px] font-medium text-primary">{row.actor_email || "System"}</span>,
    },
    {
      key: "action",
      header: "Action",
      cell: (row) => <Badge tone="accent">{row.action}</Badge>,
    },
    {
      key: "target",
      header: "Target",
      cell: (row) => (
        <span className="block max-w-[220px] truncate font-mono text-[12px] text-muted">
          {row.target_type}
          {row.target_id ? ` · ${row.target_id}` : ""}
        </span>
      ),
    },
    {
      key: "ip",
      header: "IP address",
      cell: (row) => <span className="font-mono text-[12px] text-muted">{row.ip_address || "—"}</span>,
    },
  ];

  const auditFilterGroups: FilterGroup[] = [
    {
      key: "target_type",
      label: "Target",
      value: auditTargetType,
      options: TARGET_TYPE_OPTIONS,
      onChange: (value) => {
        setAuditTargetType(value);
        setAuditOffset(0);
      },
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div>
        <h1 className="text-large-title text-primary">Security</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Active sessions across the platform and an immutable, redacted audit log of admin actions.
        </p>
      </div>

      <div className="mt-5 inline-flex items-center rounded-full bg-fill p-[3px]" role="tablist" aria-label="Security sections">
        {(
          [
            { key: "sessions", label: "Active Sessions", icon: MonitorSmartphone },
            { key: "audit", label: "Audit Logs", icon: ScrollText },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={cn(
                "press inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition-colors",
                active ? "bg-surface text-primary shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-muted hover:text-primary",
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "sessions" ? (
        <div className="mt-4 space-y-4">
          <FilterBar
            search={sessionSearch}
            onSearchChange={(value) => {
              setSessionSearch(value);
              setSessionOffset(0);
            }}
            searchPlaceholder="Search by user, email, IP, or device…"
            actions={
              <Button variant="outline" size="sm" onClick={() => void loadSessions()} loading={sessionsLoading}>
                Refresh
              </Button>
            }
          />
          <DataTable
            rows={sessions}
            columns={sessionColumns}
            keyOf={(row) => row.id}
            loading={sessionsLoading}
            error={sessionsError}
            total={sessionTotal}
            limit={PAGE_SIZE}
            offset={sessionOffset}
            onPageChange={setSessionOffset}
            rowActions={(row) => (
              <Button variant="danger-soft" size="sm" onClick={() => setRevokeTarget(row)}>
                Revoke
              </Button>
            )}
            emptyIcon={<MonitorSmartphone />}
            emptyTitle="No active sessions"
            emptyDescription="No users are currently signed in, or none match this search."
          />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <FilterBar
            search={auditSearch}
            onSearchChange={(value) => {
              setAuditSearch(value);
              setAuditOffset(0);
            }}
            searchPlaceholder="Search by action, actor email, or target…"
            filters={auditFilterGroups}
            dateRange={{
              from: auditFrom,
              to: auditTo,
              onChange: (from, to) => {
                setAuditFrom(from);
                setAuditTo(to);
                setAuditOffset(0);
              },
            }}
            onExport={() => exportLogs("csv")}
            exporting={exporting}
            actions={
              <Button variant="outline" size="sm" onClick={() => void exportLogs("json")} disabled={exporting}>
                Export JSON
              </Button>
            }
          />
          <DataTable
            rows={logs}
            columns={auditColumns}
            keyOf={(row) => row.id}
            loading={logsLoading}
            error={logsError}
            total={logTotal}
            limit={PAGE_SIZE}
            offset={auditOffset}
            onPageChange={setAuditOffset}
            onRowClick={(row) => setSelectedLog(row)}
            emptyIcon={<ShieldCheck />}
            emptyTitle="No audit logs match"
            emptyDescription="Try clearing the filters or date range."
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke this session?"
        description={
          revokeTarget
            ? `${revokeTarget.user_email} will be signed out of ${revokeTarget.device_label} immediately.`
            : undefined
        }
        confirmLabel="Revoke session"
        onConfirm={doRevoke}
      >
        {revokeTarget ? (
          <div className="flex items-center gap-2 rounded-[12px] bg-secondary/70 px-3 py-2 text-[12.5px] text-muted">
            <KeyRound className="size-3.5 shrink-0" />
            <span className="truncate">
              {revokeTarget.ip_address || "Unknown IP"} · last used {formatRelative(revokeTarget.last_used_at)}
            </span>
          </div>
        ) : null}
      </ConfirmDialog>

      <AuditDiffSheet open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)} log={selectedLog} />
    </div>
  );
}

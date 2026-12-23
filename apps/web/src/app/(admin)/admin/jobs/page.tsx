"use client";

import { useCallback, useEffect, useState } from "react";
import { HardDrive, ListChecks, RefreshCw, RotateCcw, Trash2, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage, formatBytes, formatDateTime, formatRelative } from "@/lib/format";
import type { AdminJobRow } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status-badge";
import { FilterBar } from "@/components/admin/filter-bar";
import { ReauthConfirmDialog } from "@/components/admin/reauth-confirm-dialog";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "gray" | "accent"> = {
  succeeded: "success",
  running: "accent",
  queued: "warning",
  failed: "danger",
  canceled: "gray",
};

export default function AdminJobsPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<AdminJobRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [orphans, setOrphans] = useState<{
    orphan_files: Array<{ key: string; size_bytes: number }>;
    missing_files: Array<{ document_id: string; title: string; storage_key: string }>;
    orphan_count: number;
    missing_count: number;
    total_orphan_bytes: number;
  } | null>(null);
  const [orphansLoading, setOrphansLoading] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.jobs.list({
        search: search || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        limit: 100,
      });
      setJobs(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  const loadOrphans = useCallback(async () => {
    setOrphansLoading(true);
    try {
      setOrphans(await api.admin.jobs.orphans());
    } catch (err) {
      toast.error("Couldn't scan storage", errorMessage(err));
    } finally {
      setOrphansLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadOrphans();
  }, [loadOrphans]);

  const retry = async (id: string) => {
    setBusyId(id);
    try {
      await api.admin.jobs.retry(id);
      toast.success("Retry queued");
      await load();
    } catch (err) {
      toast.error("Couldn't retry", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (id: string) => {
    setBusyId(id);
    try {
      await api.admin.jobs.cancel(id);
      toast.success("Job canceled");
      await load();
    } catch (err) {
      toast.error("Couldn't cancel", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const retryFailed = async () => {
    setBulkBusy(true);
    try {
      const res = await api.admin.jobs.retryFailed();
      toast.success("Retry queued", `${res.queued} failed documents re-queued.`);
      await load();
    } catch (err) {
      toast.error("Couldn't retry failed jobs", errorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  };

  const cleanupJobs = async () => {
    setBulkBusy(true);
    try {
      const res = await api.admin.jobs.cleanup(30);
      toast.success("Old jobs cleaned", `${res.deleted} succeeded jobs removed.`);
      await load();
    } catch (err) {
      toast.error("Couldn't clean jobs", errorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  };

  const cleanupStorage = async (password: string) => {
    if (!orphans || orphans.orphan_files.length === 0) return;
    const res = await api.admin.jobs.cleanupStorage(
      orphans.orphan_files.map((item) => item.key),
      password,
    );
    toast.success("Storage cleaned", `${res.deleted_count} orphan files deleted.`);
    await loadOrphans();
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">Jobs & Storage</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Monitor ingestion jobs, retry or cancel failures, and clean orphaned files.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" loading={bulkBusy} onClick={() => void retryFailed()} leftIcon={<RotateCcw className="size-3.5" />}>
            Retry failed
          </Button>
          <Button size="sm" variant="ghost" loading={bulkBusy} onClick={() => void cleanupJobs()}>
            Clean old jobs
          </Button>
        </div>
      </div>

      <FilterBar
        className="mt-4"
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by document or owner…"
        filters={[
          {
            key: "status",
            label: "Status",
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "succeeded", label: "Succeeded" },
              { value: "failed", label: "Failed" },
              { value: "canceled", label: "Canceled" },
            ],
          },
        ]}
        actions={
          <Button size="sm" variant="outline" loading={loading} onClick={() => void load()} leftIcon={<RefreshCw className="size-3.5" />}>
            Refresh
          </Button>
        }
      />

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-4 overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState icon={<ListChecks />} title="No ingestion jobs" description="Jobs appear when documents are uploaded or re-indexed." />
        ) : (
          <div className="thin-scrollbar overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-separator bg-secondary/60 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Timing</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-b border-separator last:border-0 hover:bg-fill/30">
                    <td className="max-w-[260px] px-4 py-3">
                      <p className="truncate font-semibold text-primary">{job.document_title || job.document_original_name || job.document_id}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-faint">{job.id}</p>
                    </td>
                    <td className="max-w-[190px] truncate px-4 py-3 text-muted">{job.owner?.email || "—"}</td>
                    <td className="px-4 py-3 text-muted">
                      {job.stage} · {job.progress_pct}% {job.attempts > 1 ? `· attempt ${job.attempts}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[job.status] || "gray"}>{job.status}</Badge>
                      {job.error_log ? <p className="mt-1 max-w-[200px] truncate text-[11px] text-danger" title={job.error_log}>{job.error_log}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-faint">
                      <p>{formatRelative(job.created_at)}</p>
                      {job.duration_ms != null ? <p className="mt-0.5 text-[11.5px]">{job.duration_ms} ms</p> : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {["queued", "running", "failed"].includes(job.status) ? (
                          <Button size="sm" variant="ghost" loading={busyId === job.id} onClick={() => void retry(job.id)}>
                            Retry
                          </Button>
                        ) : null}
                        {["queued", "running"].includes(job.status) ? (
                          <Button size="icon-sm" variant="ghost" aria-label="Cancel job" loading={busyId === job.id} onClick={() => void cancel(job.id)}>
                            <XCircle className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-2 px-1 text-[12px] text-faint">{total} total jobs</p>

      <section className="mt-5 rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-primary">
              <HardDrive className="size-4" /> Storage hygiene
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {orphans
                ? `${orphans.orphan_count} orphan files (${formatBytes(orphans.total_orphan_bytes)}) · ${orphans.missing_count} missing files`
                : "Scanning storage…"}
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" loading={orphansLoading} onClick={() => void loadOrphans()}>
              Rescan
            </Button>
            <Button
              size="sm"
              variant="danger-soft"
              disabled={!orphans || orphans.orphan_files.length === 0}
              onClick={() => setCleanupOpen(true)}
              leftIcon={<Trash2 className="size-3.5" />}
            >
              Clean orphans
            </Button>
          </div>
        </div>
        {orphans && orphans.orphan_files.length > 0 ? (
          <div className="mt-3 space-y-1.5">
            {orphans.orphan_files.slice(0, 12).map((file) => (
              <div key={file.key} className="flex items-center justify-between gap-2 rounded-[10px] bg-fill/50 px-3 py-1.5 text-[12px]">
                <span className="min-w-0 flex-1 truncate text-muted">{file.key}</span>
                <span className="shrink-0 text-faint">{formatBytes(file.size_bytes)}</span>
              </div>
            ))}
          </div>
        ) : null}
        {orphans && orphans.missing_files.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-[13px] font-semibold text-warning">Documents with missing files</h3>
            <div className="mt-1.5 space-y-1.5">
              {orphans.missing_files.slice(0, 8).map((file) => (
                <div key={file.document_id} className="rounded-[10px] bg-warning-soft px-3 py-1.5 text-[12px] text-secondary">
                  {file.title} · <span className="text-faint">{formatDateTime(file.storage_key)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <ReauthConfirmDialog
        open={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        title="Delete orphaned files"
        description={`This permanently deletes ${orphans?.orphan_count ?? 0} unreferenced files. Confirm with your admin password.`}
        confirmLabel="Delete orphan files"
        onConfirm={cleanupStorage}
      />
    </div>
  );
}

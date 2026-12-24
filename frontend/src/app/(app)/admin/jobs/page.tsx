"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, XCircle } from "lucide-react";
import { useToast } from "@/components/providers";
import { adminJobAction, adminRetryFailedJobs, listAdminJobs } from "@/lib/backend";
import { cn } from "@/lib/utils";

export default function AdminJobsPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const res = await listAdminJobs(statusFilter);
      setJobs(res.items || []);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Ingestion Jobs</h1>
          <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Retry, cancel, and inspect document indexing jobs.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["all", "queued", "running", "failed", "succeeded"].map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)} className={cn("rounded-full px-3.5 py-1.5 text-[12px] font-semibold capitalize", statusFilter === s ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-secondary)] text-[var(--text-secondary)]")}>{s}</button>
          ))}
          <button
            onClick={async () => {
              try {
                const res = await adminRetryFailedJobs();
                toast(`Re-queued ${res.queued} failed job(s)`, "success");
                await load();
              } catch (err) {
                toast((err as Error).message, "error");
              }
            }}
            className="ios-btn-secondary rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
          >
            Retry all failed
          </button>
        </div>
      </div>
      <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
        {jobs.map((job) => (
          <div key={String(job.id)} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{String(job.document_title || job.document_original_name || job.document_id || "Document")}</p>
              <p className="truncate text-[11.5px] text-[var(--text-tertiary)]">{String(job.stage || "")} · {String(job.status || "")} · {String(job.progress_pct ?? 0)}% · {String(job.owner_id || "")}</p>
            </div>
            {job.error_log ? <p className="w-full truncate text-[11.5px] text-[var(--danger)]">{String(job.error_log)}</p> : null}
            <button
              onClick={async () => {
                try { await adminJobAction(String(job.id), "retry"); await load(); toast("Retry queued", "success"); } catch (err) { toast((err as Error).message, "error"); }
              }}
              className="text-[var(--accent)]"
              title="Retry job"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            {["queued", "running"].includes(String(job.status)) ? (
              <button
                onClick={async () => {
                  try { await adminJobAction(String(job.id), "cancel"); await load(); } catch (err) { toast((err as Error).message, "error"); }
                }}
                className="text-[var(--danger)]"
                title="Cancel job"
              >
                <XCircle className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        ))}
        {jobs.length === 0 ? <p className="px-4 py-10 text-center text-[13px] text-[var(--text-tertiary)]">No jobs found.</p> : null}
      </div>
    </div>
  );
}

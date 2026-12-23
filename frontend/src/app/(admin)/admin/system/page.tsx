"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatBytes } from "@/lib/format";
import type { AdminHealthDetail } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status-badge";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

export default function AdminSystemPage() {
  const { toast } = useToast();
  const [detail, setDetail] = useState<AdminHealthDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await api.admin.ai.healthDetail());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleSetting = async (key: "maintenance_mode" | "signup_open" | "invite_only", current: boolean) => {
    setSaving(key);
    try {
      await api.admin.ai.updateSettings({ [key]: !current });
      toast.success("Platform setting updated");
      await load();
    } catch (err) {
      toast.error("Couldn't update setting", errorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const settings = (detail?.diagnostics?.settings || {}) as Record<string, unknown>;
  const maintenance = Boolean(settings.maintenance_mode);
  const signupOpen = settings.signup_open === undefined ? true : Boolean(settings.signup_open);
  const inviteOnly = Boolean(settings.invite_only);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">System</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Database, storage, embedding health, and platform-wide operational switches.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/jobs">
            <Button size="sm" variant="outline" leftIcon={<HardDrive className="size-3.5" />}>Jobs & storage</Button>
          </Link>
          <Button size="sm" variant="outline" loading={loading} onClick={() => void load()} leftIcon={<RefreshCw className="size-3.5" />}>
            Refresh
          </Button>
        </div>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      {loading && !detail ? (
        <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-40 rounded-[20px]" />)}
        </div>
      ) : !detail ? (
        <EmptyState className="mt-6" icon={<Cpu />} title="System diagnostics unavailable" />
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-3">
            <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-[11px] bg-accent-soft text-accent"><Database className="size-4" /></span>
                <h2 className="text-[15px] font-semibold text-primary">Database</h2>
              </div>
              <dl className="mt-3 space-y-2 text-[13px]">
                <div className="flex justify-between gap-2"><dt className="text-muted">Engine</dt><dd className="font-semibold text-primary">{detail.db.engine}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Size</dt><dd className="font-semibold text-primary">{formatBytes(detail.db.size_bytes)}</dd></div>
                {Object.entries(detail.db.counts).slice(0, 7).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt className="capitalize text-muted">{key.replace("_", " ")}</dt>
                    <dd className="font-semibold tabular text-primary">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-[11px] bg-indigo-soft text-indigo"><Cpu className="size-4" /></span>
                <h2 className="text-[15px] font-semibold text-primary">Embeddings</h2>
              </div>
              <dl className="mt-3 space-y-2 text-[13px]">
                <div><dt className="text-muted">Active model</dt><dd className="break-all font-semibold text-primary">{detail.embeddings.active_model}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Mode</dt><dd className="font-semibold text-primary">{detail.embeddings.mode}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Stale chunks</dt><dd className={cn("font-semibold tabular", detail.embeddings.stale_chunks > 0 ? "text-warning" : "text-success")}>{detail.embeddings.stale_chunks}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Stale documents</dt><dd className={cn("font-semibold tabular", detail.embeddings.stale_documents > 0 ? "text-warning" : "text-success")}>{detail.embeddings.stale_documents}</dd></div>
              </dl>
              {detail.embeddings.needs_reindex ? (
                <p className="mt-3 flex items-start gap-1.5 rounded-[12px] bg-warning-soft px-3 py-2 text-[12px] font-medium text-secondary">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  Some chunks were embedded with an older model. Re-index documents from Content to refresh them.
                </p>
              ) : (
                <p className="mt-3 flex items-center gap-1.5 rounded-[12px] bg-success-soft px-3 py-2 text-[12px] font-medium text-success">
                  <ShieldCheck className="size-3.5" /> All chunks use the active embedding model.
                </p>
              )}
            </section>

            <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-[11px] bg-warning-soft text-warning"><HardDrive className="size-4" /></span>
                <h2 className="text-[15px] font-semibold text-primary">Storage</h2>
              </div>
              <dl className="mt-3 space-y-2 text-[13px]">
                <div className="flex justify-between gap-2"><dt className="text-muted">Backend</dt><dd className="font-semibold text-primary">{detail.storage.backend}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Healthy</dt><dd><Badge tone={detail.storage.healthy ? "success" : "danger"}>{detail.storage.healthy ? "Yes" : "No"}</Badge></dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Used</dt><dd className="font-semibold text-primary">{formatBytes(detail.storage.used_bytes)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Quota</dt><dd className="font-semibold text-primary">{formatBytes(detail.storage.quota_bytes)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted">Files</dt><dd className="font-semibold tabular text-primary">{detail.storage.file_count}</dd></div>
              </dl>
            </section>
          </div>

          <section className="mt-4 rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
            <div className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-[11px] bg-danger-soft text-danger"><Wrench className="size-4" /></span>
              <div>
                <h2 className="text-[15px] font-semibold text-primary">Platform switches</h2>
                <p className="text-[12px] text-muted">Changes apply immediately and are recorded in the audit log.</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {([
                { key: "maintenance_mode" as const, label: "Maintenance mode", description: "Block regular users with HTTP 503 while admins stay available.", active: maintenance },
                { key: "signup_open" as const, label: "Open registration", description: "Allow new email/password sign-ups.", active: signupOpen },
                { key: "invite_only" as const, label: "Invite-only registration", description: "Require a valid workspace invite token to create an account.", active: inviteOnly },
              ]).map((item) => (
                <div key={item.key} className="flex items-start justify-between gap-3 rounded-[14px] bg-fill/40 px-3.5 py-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-primary">{item.label}</p>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.active}
                    aria-label={item.label}
                    disabled={saving === item.key}
                    onClick={() => void toggleSetting(item.key, item.active)}
                    className={cn(
                      "relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50",
                      item.active ? "bg-success" : "bg-fill-strong",
                    )}
                  >
                    <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform", item.active ? "translate-x-[22px]" : "translate-x-0.5")} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <p className="mt-4 px-1 text-[12px] text-faint">
            Version {detail.system.version} · {detail.system.environment} · embeddings {detail.system.embedding_mode} · OCR{" "}
            {detail.system.ocr_enabled ? "enabled" : "disabled"}
          </p>
        </>
      )}
    </div>
  );
}

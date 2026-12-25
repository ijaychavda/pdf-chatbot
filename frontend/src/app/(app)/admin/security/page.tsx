"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth, useToast } from "@/components/providers";
import { canRevokeAdminSessions } from "@/lib/permissions";
import { listAdminAuditLogs, listAdminSessions, revokeAdminSession } from "@/lib/backend";
import { formatRelativeTime } from "@/lib/utils";

export default function AdminSecurityPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canRevoke = canRevokeAdminSessions(user?.role);
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [sessions, setSessions] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([listAdminAuditLogs(search), listAdminSessions(search)]);
      setLogs(a.items || []);
      setSessions(s.items || []);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [search, toast]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Security &amp; Audit</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Audit log and active session management.</p>
      </div>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search email, action, session..." className="ios-input w-full max-w-sm px-3.5 py-2 text-[13.5px]" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="ios-card overflow-hidden">
          <p className="border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Active Sessions ({sessions.length})</p>
          <div className="divide-y divide-[var(--separator)] max-h-[60vh] overflow-y-auto">
            {sessions.map((s) => (
              <div key={String(s.id)} className="flex items-center gap-3 px-4 py-3 text-[12.5px]">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{String(s.user_email || "")}</p>
                  <p className="truncate text-[11px] text-[var(--text-tertiary)]">{String(s.device_label || "")} · {String(s.ip_address || "")}</p>
                </div>
                {canRevoke ? (
                  <button onClick={async () => { try { await revokeAdminSession(String(s.id)); await load(); toast("Session revoked", "info"); } catch (err) { toast((err as Error).message, "error"); } }} className="text-[11.5px] font-semibold text-[var(--danger)]">Revoke</button>
                ) : (
                  <span className="text-[11px] text-[var(--text-tertiary)]">View only</span>
                )}
              </div>
            ))}
          </div>
        </section>
        <section className="ios-card overflow-hidden">
          <p className="border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Audit Logs ({logs.length})</p>
          <div className="divide-y divide-[var(--separator)] max-h-[60vh] overflow-y-auto">
            {logs.map((log) => (
              <div key={String(log.id)} className="px-4 py-2.5 text-[12px]">
                <p className="font-semibold">{String(log.action || "")}</p>
                <p className="text-[11px] text-[var(--text-tertiary)]">{String(log.actor_email || "system")} · {formatRelativeTime(String(log.created_at || ""))}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

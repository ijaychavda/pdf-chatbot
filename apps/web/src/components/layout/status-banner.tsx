"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, Megaphone, ShieldAlert, Wrench, X } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import type { PublicConfig } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";

/**
 * Fixed top banner for impersonation sessions and platform maintenance mode.
 * Toggles a root class so the application shell shifts down by the banner height.
 */
export function StatusBanner() {
  const { user, impersonating, stopImpersonating } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [stopping, setStopping] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    api.config
      .public()
      .then((data) => {
        if (!cancelled) setConfig(data);
      })
      .catch(() => {
        // Public config is best-effort; the shell still works without it.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const maintenance = Boolean(config?.maintenance_mode);
  const active = Boolean(impersonating) || maintenance;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("status-banner-active", active);
    return () => root.classList.remove("status-banner-active");
  }, [active]);

  const announcementList = (config?.announcements || []).filter((item) => {
    if (dismissed.includes(item.id)) return false;
    if (!user) return false;
    const targetRole = (item as { target_role?: string | null }).target_role;
    return !targetRole || targetRole === user.role;
  });

  if (!active) {
    if (announcementList.length === 0) return null;
    const severityStyle = {
      info: "border-accent/25 bg-surface text-primary",
      warning: "border-warning/30 bg-warning-soft text-secondary",
      critical: "border-danger/30 bg-danger-soft text-danger",
    } as const;
    return (
      <div className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2">
        {announcementList.slice(0, 2).map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-[16px] border px-3.5 py-3 shadow-float backdrop-blur-xl dark:border-white/10 ${severityStyle[item.severity] || severityStyle.info}`}
          >
            <Megaphone className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold">{item.title}</p>
              <p className="mt-0.5 text-[12px] leading-snug opacity-90">{item.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss announcement"
              onClick={() => setDismissed((prev) => [...prev, item.id])}
              className="press grid size-6 shrink-0 place-items-center rounded-full opacity-60 hover:bg-black/5 hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    );
  }

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await stopImpersonating();
      toast.success("Impersonation ended", "You're back in your own account.");
      router.push("/admin/users");
    } catch (error) {
      toast.error("Couldn't stop impersonation", errorMessage(error));
    } finally {
      setStopping(false);
    }
  };

  if (impersonating) {
    return (
      <div
        role="status"
        className="fixed inset-x-0 top-0 z-[130] flex h-10 items-center justify-center gap-3 bg-warning-soft px-3 text-[13px] font-semibold text-warning backdrop-blur-xl dark:bg-[#3a2a05]"
      >
        <ShieldAlert className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">
          Impersonating <span className="font-bold">{user?.email ?? "another account"}</span>
          {impersonating.impersonator_email ? ` · admin ${impersonating.impersonator_email}` : ""}
        </span>
        <button
          type="button"
          onClick={() => void handleStop()}
          disabled={stopping}
          className="press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-warning px-3 text-[12px] font-semibold text-white disabled:opacity-60"
        >
          {stopping ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          Exit impersonation
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[130] flex h-10 items-center justify-center gap-2 bg-danger-soft px-3 text-[13px] font-semibold text-danger backdrop-blur-xl"
    >
      <Wrench className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">
        Maintenance mode is active. Some features may be temporarily unavailable.
      </span>
    </div>
  );
}

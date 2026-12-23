"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  BadgeCheck,
  Check,
  CircleAlert,
  Database,
  Download,
  FileText,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  Minus,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
  Type,
  UserRound,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { api, fetchHealth, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatNumber, formatRelative, parseDate, pluralize } from "@/lib/format";
import type {
  AccentName,
  DashboardSummary,
  Density,
  HealthOut,
  ResponseStyle,
  ThemeMode,
  UserSessionOut,
} from "@/lib/types";
import { DEFAULT_PREFERENCES } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { ConfirmDialog } from "@/components/ui/sheet";
import { InlineError } from "@/components/ui/feedback";
import { Toggle } from "@/components/ui/toggle";
import {
  AppleGlyph,
  FormField,
  GoogleGlyph,
  PasswordInput,
  StrengthMeter,
} from "@/components/auth/auth-ui";

/* ------------------------------------------------------------------ config */

const SECTION_LINKS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "account", label: "Account", icon: UserRound },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "ai", label: "AI & RAG", icon: Sparkles },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "data", label: "Data & privacy", icon: Database },
  { id: "system", label: "System", icon: Activity },
];

const THEME_OPTIONS: { value: ThemeMode; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", hint: "Bright pearl surfaces", icon: Sun },
  { value: "dark", label: "Dark", hint: "Deep graphite canvas", icon: Moon },
  { value: "system", label: "System", hint: "Match your device", icon: Monitor },
];

const ACCENT_OPTIONS: { value: AccentName; label: string; color: string; darkColor: string }[] = [
  { value: "blue", label: "Blue", color: "#007AFF", darkColor: "#0A84FF" },
  { value: "indigo", label: "Indigo", color: "#5856D6", darkColor: "#5E5CE6" },
  { value: "violet", label: "Violet", color: "#AF52DE", darkColor: "#BF5AF2" },
  { value: "teal", label: "Teal", color: "#12A5B8", darkColor: "#40C8E0" },
  { value: "orange", label: "Orange", color: "#F08A00", darkColor: "#FF9F0A" },
  { value: "pink", label: "Pink", color: "#FF2D55", darkColor: "#FF375F" },
];

const RESPONSE_STYLES: { value: ResponseStyle; label: string; hint: string }[] = [
  { value: "concise", label: "Concise", hint: "Short, direct answers that stick to the essentials." },
  { value: "balanced", label: "Balanced", hint: "Clear structure with just enough supporting context." },
  { value: "detailed", label: "Detailed", hint: "Thorough explanations with more supporting detail and nuance." },
];

const MIN_CITATIONS = 3;
const MAX_CITATIONS = 10;

/* ------------------------------------------------------------------ helpers */

function SettingsCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function SectionTitle({ id, title, subtitle }: { id: string; title: string; subtitle: string }) {
  return (
    <div id={id} className="mb-2.5 scroll-mt-24 px-1">
      <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-primary sm:text-[21px]">{title}</h2>
      <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>
    </div>
  );
}

function IconTile({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "accent" | "danger" | "success" }) {
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[11px] [&>svg]:size-[18px]",
        tone === "accent"
          ? "bg-accent-soft text-accent"
          : tone === "danger"
            ? "bg-danger-soft text-danger"
            : tone === "success"
              ? "bg-success-soft text-success"
              : "bg-fill text-muted",
      )}
    >
      {children}
    </span>
  );
}

function InfoRow({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
      <span className="inline-flex min-w-0 items-center gap-2 text-[13px] text-muted">
        {icon ? <span className="shrink-0 text-faint [&>svg]:size-4">{icon}</span> : null}
        <span className="truncate">{label}</span>
      </span>
      <span className="min-w-0 max-w-[65%] truncate text-right text-[13px] font-semibold text-primary" title={typeof value === "string" ? value : undefined}>
        {value}
      </span>
    </div>
  );
}

function ThemePreview({ mode }: { mode: ThemeMode }) {
  const pane = (dark: boolean, key?: string) => (
    <div key={key} className={cn("flex h-full flex-1 gap-1 p-1.5", dark ? "bg-[#000000]" : "bg-[#f2f2f7]")}>
      <div className={cn("w-3 rounded-[4px]", dark ? "bg-[#1c1c1e]" : "bg-white/85")} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={cn("h-2 w-2/3 rounded-[3px]", dark ? "bg-white/70" : "bg-black/60")} />
        <div className={cn("flex-1 rounded-[5px]", dark ? "bg-[#1c1c1e]" : "bg-white")} />
        <div className="h-2 w-1/2 rounded-full bg-accent" />
      </div>
    </div>
  );
  return (
    <span className="flex h-[74px] overflow-hidden rounded-[11px] border border-black/5 dark:border-white/10">
      {mode === "system" ? (
        <>
          {pane(false, "light")}
          {pane(true, "dark")}
        </>
      ) : (
        pane(mode === "dark", mode)
      )}
    </span>
  );
}

function isMobileUserAgent(userAgent: string | null | undefined): boolean {
  return /mobile|iphone|ipad|android/i.test(userAgent || "");
}

/* ------------------------------------------------------------------ security cards */

function TwoFactorCard() {
  const { toast } = useToast();
  const [status, setStatus] = useState<{ enabled: boolean; pending_setup: boolean; required: boolean; remaining_recovery_codes: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupData, setSetupData] = useState<{ secret: string; otpauth_url: string; recovery_codes: string[] } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disabling, setDisabling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await api.mfa.status());
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startSetup = async () => {
    setBusy(true);
    setError(null);
    try {
      setSetupData(await api.mfa.setup());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const enable = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.mfa.enable(code.trim());
      toast.success("Two-factor authentication enabled", "You'll be asked for a code on future sign-ins.");
      setSetupData(null);
      setCode("");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (!password.trim()) {
      setError("Enter your password to disable two-factor authentication.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.mfa.disable({ password: password.trim() });
      toast.success("Two-factor authentication disabled");
      setPassword("");
      setDisabling(false);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard>
      <div className="px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <IconTile tone={status?.enabled ? "success" : "default"}>
            <Smartphone />
          </IconTile>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[14px] font-semibold text-primary">Two-factor authentication</p>
              {loading ? null : status?.enabled ? (
                <Badge tone="success">Enabled</Badge>
              ) : status?.required ? (
                <Badge tone="warning">Required for your role</Badge>
              ) : (
                <Badge tone="gray">Not enabled</Badge>
              )}
            </div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              Protect your account with a time-based authenticator code (TOTP) and single-use recovery codes.
            </p>
          </div>
        </div>

        {error ? <InlineError message={error} className="mt-3" /> : null}

        {!status?.enabled && setupData ? (
          <div className="mt-4 space-y-3 rounded-[14px] bg-fill/50 p-3.5">
            <p className="text-[12.5px] font-semibold text-primary">1. Add this secret to your authenticator app</p>
            <code className="block break-all rounded-[10px] bg-surface px-3 py-2 text-[12.5px] font-medium text-primary">{setupData.secret}</code>
            <p className="break-all text-[11.5px] text-faint">{setupData.otpauth_url}</p>
            <details className="text-[12px] text-muted">
              <summary className="cursor-pointer font-semibold text-primary">Recovery codes (save these now)</summary>
              <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[12px]">
                {setupData.recovery_codes.map((item) => (
                  <span key={item} className="rounded-[8px] bg-surface px-2 py-1">{item}</span>
                ))}
              </div>
            </details>
            <p className="text-[12.5px] font-semibold text-primary">2. Enter the 6-digit code</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className="input-base min-w-0 flex-1"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                autoComplete="one-time-code"
              />
              <Button loading={busy} onClick={() => void enable()}>Enable 2FA</Button>
            </div>
          </div>
        ) : null}

        {status?.enabled ? (
          <div className="mt-4 space-y-3">
            <p className="text-[12px] text-muted">{status.remaining_recovery_codes} recovery codes remaining.</p>
            {disabling ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  className="input-base min-w-0 flex-1"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Confirm your password"
                  autoComplete="current-password"
                />
                <Button variant="danger" loading={busy} onClick={() => void disable()}>Confirm disable</Button>
                <Button variant="secondary" onClick={() => setDisabling(false)} disabled={busy}>Cancel</Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setDisabling(true)} disabled={loading}>Disable 2FA</Button>
            )}
          </div>
        ) : !setupData ? (
          <div className="mt-3">
            <Button variant="tinted" size="sm" loading={busy} onClick={() => void startSetup()} disabled={loading}>
              Set up two-factor authentication
            </Button>
          </div>
        ) : null}
      </div>
    </SettingsCard>
  );
}

function EmailVerificationCard() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  if (user?.email_verified) return null;

  const requestVerification = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.auth.requestEmailVerification();
      setMessage(res.message);
      if (res.verify_url) setLink(res.verify_url);
      await refreshUser?.();
      toast.success("Verification requested", res.message);
    } catch (err) {
      toast.error("Couldn't send verification", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard>
      <div className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
        <div className="flex items-start gap-3">
          <IconTile tone="accent"><ShieldCheck /></IconTile>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-primary">Verify your email address</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              {message || `Confirm ${user?.email} so we can send you security and account emails.`}
            </p>
            {link ? (
              <a href={link} className="mt-1.5 inline-block break-all text-[12px] font-semibold text-accent hover:underline">
                Open verification link
              </a>
            ) : null}
          </div>
        </div>
        <Button size="sm" variant="tinted" loading={busy} onClick={() => void requestVerification()}>
          Send verification email
        </Button>
      </div>
    </SettingsCard>
  );
}

function QuickLinksCard() {
  return (
    <SettingsCard>
      <div className="grid grid-cols-1 divide-y divide-separator sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <a href="/workspaces" className="press block px-4 py-4 transition-colors hover:bg-fill/40 sm:px-5">
          <p className="text-[14px] font-semibold text-primary">Team workspaces</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Create workspaces, invite teammates, and manage roles.</p>
        </a>
        <a href="/developer" className="press block px-4 py-4 transition-colors hover:bg-fill/40 sm:px-5">
          <p className="text-[14px] font-semibold text-primary">Developer tools</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Create API keys and configure signed webhooks.</p>
        </a>
      </div>
    </SettingsCard>
  );
}

/* ------------------------------------------------------------------ page */

export default function SettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, updateProfile, updatePreferences, refreshUser, setUser } = useAuth();
  const {
    mode,
    resolvedTheme,
    accent,
    density,
    reduceMotion,
    setTheme,
    setAccent,
    setDensity,
    setReduceMotion,
  } = useTheme();
  const { dataVersion, bumpDataVersion } = useUpload();

  const prefs = user?.preferences ?? DEFAULT_PREFERENCES;

  /* ------------------------------------------------------------ nav state */
  const [activeSection, setActiveSection] = useState("account");

  /* ------------------------------------------------------------ profile */
  const [name, setName] = useState(user?.full_name ?? "");
  const [savingName, setSavingName] = useState(false);
  const nameTouchedRef = useRef(false);

  useEffect(() => {
    if (!nameTouchedRef.current) setName(user?.full_name ?? "");
  }, [user?.full_name]);

  const trimmedName = name.trim();
  const nameChanged = trimmedName !== (user?.full_name ?? "").trim();
  const nameValid = trimmedName.length >= 2;

  /* ------------------------------------------------------------ oauth */
  const [oauthBusy, setOauthBusy] = useState<"google" | "apple" | null>(null);

  /* ------------------------------------------------------------ password */
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  /* ------------------------------------------------------------ sessions */
  const [sessions, setSessions] = useState<UserSessionOut[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  /* ------------------------------------------------------------ data */
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [exportingData, setExportingData] = useState(false);
  const [deleteChatsOpen, setDeleteChatsOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  /* ------------------------------------------------------------ health */
  const [health, setHealth] = useState<HealthOut | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  /* ------------------------------------------------------------ loaders */

  const savePref = useCallback(
    async (partial: Partial<typeof DEFAULT_PREFERENCES>) => {
      try {
        await updatePreferences(partial);
      } catch {
        // AuthProvider already rolled back the value and surfaced a toast.
      }
    },
    [updatePreferences],
  );

  const loadSessions = useCallback(async (silent = false) => {
    if (!silent) setSessionsLoading(true);
    try {
      const res = await api.me.sessions();
      setSessions(res.items);
      setSessionsError(null);
    } catch (err) {
      setSessionsError(errorMessage(err));
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      const data = await api.dashboard.summary();
      setSummary(data);
    } catch {
      // Fall back to the storage totals on /me when the summary can't be loaded.
    }
  }, []);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await fetchHealth();
      setHealth(data);
      setHealthError(null);
    } catch (err) {
      setHealthError(errorMessage(err));
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
    void loadHealth();
    void refreshUser();
  }, [loadSessions, loadHealth, refreshUser]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, dataVersion]);

  // Scroll-spy for the section nav.
  useEffect(() => {
    const sections = SECTION_LINKS.map((link) => document.getElementById(link.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const first = visible[0]?.target as HTMLElement | undefined;
        if (first?.id) setActiveSection(first.id);
      },
      { rootMargin: "-12% 0px -70% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const goToSection = useCallback(
    (id: string) => {
      setActiveSection(id);
      const target = document.getElementById(id);
      if (!target) return;
      const smooth = !reduceMotion && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    },
    [reduceMotion],
  );

  /* ------------------------------------------------------------ handlers */

  const handleSaveName = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!nameValid || !nameChanged || savingName) return;
      setSavingName(true);
      try {
        await updateProfile(trimmedName);
        nameTouchedRef.current = false;
        toast.success("Profile updated", "Your display name has been saved.");
      } catch (err) {
        toast.error("Couldn't update profile", errorMessage(err));
      } finally {
        setSavingName(false);
      }
    },
    [nameChanged, nameValid, savingName, toast, trimmedName, updateProfile],
  );

  const handleOAuth = useCallback(
    async (provider: "google" | "apple") => {
      setOauthBusy(provider);
      try {
        await api.auth.oauth(provider);
      } catch (err) {
        toast.info(
          `${provider === "google" ? "Google" : "Apple"} sign-in isn't connected yet`,
          errorMessage(err),
        );
      } finally {
        setOauthBusy(null);
      }
    },
    [toast],
  );

  const handleChangePassword = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (pwBusy) return;
      if (!currentPw) {
        setPwError("Enter your current password.");
        return;
      }
      if (newPw.length < 8 || !/[A-Za-z]/.test(newPw) || !/\d/.test(newPw)) {
        setPwError("Your new password must be at least 8 characters and include a letter and a number.");
        return;
      }
      if (newPw !== confirmPw) {
        setPwError("The new passwords don't match.");
        return;
      }
      if (newPw === currentPw) {
        setPwError("Choose a new password that's different from your current one.");
        return;
      }
      setPwBusy(true);
      setPwError(null);
      try {
        const res = await api.me.changePassword(currentPw, newPw);
        setCurrentPw("");
        setNewPw("");
        setConfirmPw("");
        toast.success("Password updated", res.message);
        void loadSessions(true);
      } catch (err) {
        setPwError(errorMessage(err));
      } finally {
        setPwBusy(false);
      }
    },
    [confirmPw, currentPw, loadSessions, newPw, pwBusy, toast],
  );

  const handleRevoke = useCallback(
    async (session: UserSessionOut) => {
      if (revokingId) return;
      setRevokingId(session.id);
      try {
        const res = await api.me.revokeSession(session.id);
        if (res.signed_out) {
          toast.success("Signed out", "This device has been signed out.");
          setUser(null);
          router.replace("/login");
          return;
        }
        setSessions((prev) => prev.filter((item) => item.id !== session.id));
        toast.success("Session revoked", session.device_label || "The device has been signed out.");
      } catch (err) {
        toast.error("Couldn't revoke session", errorMessage(err));
      } finally {
        setRevokingId(null);
      }
    },
    [revokingId, router, setUser, toast],
  );

  const handleExportData = useCallback(async () => {
    if (exportingData) return;
    setExportingData(true);
    try {
      const { blob, filename } = await api.me.exportAccount();
      triggerBlobDownload(blob, filename || "pdfchat-export.json");
      toast.success("Export ready", "Your workspace data has been downloaded as JSON.");
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    } finally {
      setExportingData(false);
    }
  }, [exportingData, toast]);

  const handleDeleteAllChats = useCallback(async () => {
    try {
      const res = await api.me.deleteAllChats();
      if (res.deleted > 0) {
        toast.success(`Deleted ${pluralize(res.deleted, "conversation")}`, "Saved answers were kept in your notebook.");
      } else {
        toast.info("No conversations to delete");
      }
      setDeleteChatsOpen(false);
      bumpDataVersion();
      void loadSummary();
    } catch (err) {
      toast.error("Couldn't delete conversations", errorMessage(err));
    }
  }, [bumpDataVersion, loadSummary, toast]);

  const closeDeleteAccount = useCallback(() => {
    setDeleteAccountOpen(false);
    setDeletePassword("");
    setDeleteError(null);
  }, []);

  const handleDeleteAccount = useCallback(async () => {
    if (!deletePassword) {
      setDeleteError("Enter your password to confirm.");
      return;
    }
    setDeleteError(null);
    try {
      await api.me.deleteAccount(deletePassword);
      toast.success("Account deleted", "All of your PDFs, chats, and saved answers have been removed.");
      closeDeleteAccount();
      setUser(null);
      router.replace("/login");
    } catch (err) {
      setDeleteError(errorMessage(err));
    }
  }, [closeDeleteAccount, deletePassword, router, setUser, toast]);

  /* ------------------------------------------------------------ derived */

  const memberSince = useMemo(() => {
    const date = parseDate(user?.created_at);
    return date ? date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "—";
  }, [user?.created_at]);

  if (!user) return null;

  const usedBytes = summary?.kpis.storage_used_bytes ?? user.storage_used_bytes ?? 0;
  const quotaBytes = summary?.kpis.storage_quota_bytes ?? user.storage_quota_bytes ?? 0;
  const storagePct = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;
  const storageTone = storagePct >= 90 ? "danger" : storagePct >= 75 ? "warning" : "accent";
  const kpis = summary?.kpis ?? null;
  const conversationsTotal = kpis?.conversations_total ?? null;
  const activeStyle = RESPONSE_STYLES.find((style) => style.value === prefs.response_style) ?? RESPONSE_STYLES[1];
  const citationCount = Math.max(MIN_CITATIONS, Math.min(MAX_CITATIONS, prefs.citation_count || 6));

  const databaseLabel =
    health?.database === "postgres" || health?.database === "postgresql"
      ? "PostgreSQL + pgvector"
      : health?.database === "sqlite"
        ? "SQLite"
        : health?.database || "—";
  const storageLabel =
    health?.storage === "s3" ? "S3-compatible bucket" : health?.storage === "local" ? "Local disk" : health?.storage || "—";

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">Settings</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            Manage your account, appearance, AI behavior, security, and data
          </p>
        </div>
        <HeaderActions className="hidden lg:flex" />
      </header>

      {/* Mobile section chips */}
      <nav aria-label="Settings sections" className="suggested-chip-scroll -mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:hidden">
        {SECTION_LINKS.map((link) => {
          const Icon = link.icon;
          const active = activeSection === link.id;
          return (
            <button
              key={link.id}
              type="button"
              onClick={() => goToSection(link.id)}
              className={cn(
                "press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors",
                active ? "bg-accent text-on-accent" : "bg-surface text-muted shadow-card hover:text-primary",
              )}
            >
              <Icon className="size-3.5" />
              {link.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-5 grid items-start gap-8 lg:mt-7 lg:grid-cols-[216px_minmax(0,1fr)]">
        {/* Desktop section nav */}
        <nav aria-label="Settings sections" className="sticky top-6 hidden lg:block">
          <div className="rounded-[18px] bg-surface p-2 shadow-card dark:border dark:border-white/[0.06]">
            {SECTION_LINKS.map((link) => {
              const Icon = link.icon;
              const active = activeSection === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => goToSection(link.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "press flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors",
                    active ? "bg-accent-soft text-accent" : "text-muted hover:bg-fill hover:text-primary",
                  )}
                >
                  <Icon className="size-[17px] shrink-0" strokeWidth={active ? 2.3 : 2} />
                  {link.label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 rounded-[16px] bg-fill/50 px-3.5 py-3">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">Signed in as</p>
            <p className="mt-1 truncate text-[13px] font-semibold text-primary">{user.full_name}</p>
            <p className="truncate text-[12px] text-muted">{user.email}</p>
          </div>
        </nav>

        {/* Sections */}
        <div className="min-w-0 space-y-9">
          {/* ============================================================ Account */}
          <section aria-labelledby="account-heading">
            <SectionTitle id="account" title="Account" subtitle="Your profile, sign-in email, and connected accounts" />
            <div className="space-y-3.5">
              <SettingsCard>
                <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
                  <UserAvatar user={user} size="xl" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[18px] font-semibold tracking-[-0.015em] text-primary">{user.full_name}</p>
                    <p className="truncate text-[13px] text-muted">{user.email}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-faint">
                      <span>Member since {memberSince}</span>
                      <span aria-hidden>·</span>
                      <Badge
                        tone={user.email_verified ? "success" : "warning"}
                        icon={user.email_verified ? <BadgeCheck className="size-3" /> : undefined}
                      >
                        {user.email_verified ? "Email verified" : "Email unverified"}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="border-t border-separator px-4 py-4 sm:px-5">
                  <form onSubmit={(event) => void handleSaveName(event)} className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <label htmlFor="settings-name" className="mb-1.5 block text-[13px] font-medium text-muted">
                        Display name
                      </label>
                      <input
                        id="settings-name"
                        className="input-base"
                        value={name}
                        onChange={(event) => {
                          nameTouchedRef.current = true;
                          setName(event.target.value);
                        }}
                        placeholder="Your name"
                        maxLength={100}
                        autoComplete="name"
                        aria-invalid={nameTouchedRef.current && !nameValid ? "true" : undefined}
                      />
                    </div>
                    <Button type="submit" disabled={!nameChanged || !nameValid} loading={savingName} className="sm:mb-[3px]">
                      Save name
                    </Button>
                  </form>
                  {nameTouchedRef.current && !nameValid ? (
                    <p className="mt-1.5 text-[12.5px] font-medium text-danger" role="alert">
                      Your display name must be at least 2 characters.
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-faint">This name appears on your chats, saved answers, and exports.</p>
                  )}
                </div>
              </SettingsCard>

              <SettingsCard>
                <div className="flex items-start gap-3 border-b border-separator px-4 py-3.5 sm:px-5">
                  <IconTile>
                    <KeyRound />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-primary">Connected accounts</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      Social sign-in is optional. Email and password works everywhere, including on this self-hosted
                      build.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-separator">
                  {(
                    [
                      { id: "google" as const, label: "Google", glyph: <GoogleGlyph className="size-[18px]" /> },
                      { id: "apple" as const, label: "Apple", glyph: <AppleGlyph className="size-[18px]" /> },
                    ]
                  ).map((provider) => (
                    <div key={provider.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-separator bg-surface text-primary">
                        {provider.glyph}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-primary">{provider.label}</p>
                        <p className="truncate text-[12.5px] text-muted">Not connected</p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={oauthBusy === provider.id}
                        disabled={oauthBusy !== null && oauthBusy !== provider.id}
                        onClick={() => void handleOAuth(provider.id)}
                      >
                        Connect
                      </Button>
                    </div>
                  ))}
                </div>
              </SettingsCard>
            </div>
          </section>

          {/* ============================================================ Appearance */}
          <section aria-labelledby="appearance-heading">
            <SectionTitle id="appearance" title="Appearance" subtitle="Make the workspace feel right on every device" />
            <SettingsCard>
              <div className="px-4 py-4 sm:px-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold text-primary">Theme</p>
                    <p className="mt-0.5 text-[12.5px] text-muted">Choose a look, or follow your device setting.</p>
                  </div>
                  <Badge tone="gray">{resolvedTheme === "dark" ? "Dark active" : "Light active"}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = mode === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTheme(option.value)}
                        className={cn(
                          "press rounded-[16px] border-2 p-1.5 text-left transition-all",
                          active
                            ? "border-accent shadow-[0_0_0_3.5px_var(--accent-soft)]"
                            : "border-separator hover:border-separator-strong",
                        )}
                      >
                        <ThemePreview mode={option.value} />
                        <span className="mt-2 flex items-center justify-between gap-1.5 px-1 pb-1">
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
                              <Icon className="size-3.5 shrink-0 text-muted" />
                              <span className="truncate">{option.label}</span>
                            </span>
                            <span className="mt-0.5 hidden truncate text-[11px] text-faint sm:block">{option.hint}</span>
                          </span>
                          {active ? <Check className="size-4 shrink-0 text-accent" strokeWidth={2.8} /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-separator px-4 py-4 sm:px-5">
                <p className="text-[14px] font-semibold text-primary">Accent color</p>
                <p className="mt-0.5 text-[12.5px] text-muted">Used for buttons, links, citations, and highlights.</p>
                <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-3">
                  {ACCENT_OPTIONS.map((option) => {
                    const active = accent === option.value;
                    const swatch = resolvedTheme === "dark" ? option.darkColor : option.color;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${option.label} accent`}
                        title={option.label}
                        onClick={() => setAccent(option.value)}
                        className="press group flex flex-col items-center gap-1.5 rounded-[12px] outline-none"
                      >
                        <span
                          className="grid size-10 place-items-center rounded-full text-white transition-transform group-hover:scale-105"
                          style={{
                            backgroundColor: swatch,
                            boxShadow: active
                              ? `0 0 0 2px var(--bg-surface), 0 0 0 4px ${swatch}`
                              : "inset 0 1px 0 rgba(255,255,255,0.25), 0 1px 3px rgba(0,0,0,0.15)",
                          }}
                        >
                          {active ? <Check className="size-[18px]" strokeWidth={3} /> : null}
                        </span>
                        <span className={cn("text-[11.5px] font-semibold", active ? "text-primary" : "text-muted")}>
                          {option.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-separator px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                <div className="flex items-start gap-3">
                  <IconTile>
                    <Type />
                  </IconTile>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-primary">Text density</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      Comfortable gives rows more breathing room; Compact fits more on screen.
                    </p>
                  </div>
                </div>
                <SegmentedControl<Density>
                  value={density}
                  onChange={(value) => setDensity(value)}
                  ariaLabel="Text density"
                  options={[
                    { value: "comfortable", label: "Comfortable" },
                    { value: "compact", label: "Compact" },
                  ]}
                />
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-separator px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile>
                    <Sparkles />
                  </IconTile>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-primary">Reduce motion</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      Minimize transitions, spring animations, and smooth scrolling.
                    </p>
                  </div>
                </div>
                <Toggle checked={reduceMotion} onChange={(value) => setReduceMotion(value)} label="Reduce motion" />
              </div>
            </SettingsCard>
          </section>

          {/* ============================================================ AI & RAG */}
          <section aria-labelledby="ai-heading">
            <SectionTitle id="ai" title="AI & RAG" subtitle="Control how answers are written, grounded, and cited" />
            <SettingsCard>
              <div className="px-4 py-4 sm:px-5">
                <p className="text-[14px] font-semibold text-primary">Response style</p>
                <p className="mt-0.5 text-[12.5px] text-muted">How much detail the assistant includes in each answer.</p>
                <SegmentedControl<ResponseStyle>
                  fullWidth
                  size="lg"
                  className="mt-3.5"
                  ariaLabel="Response style"
                  value={prefs.response_style}
                  onChange={(value) => void savePref({ response_style: value })}
                  options={RESPONSE_STYLES.map((style) => ({ value: style.value, label: style.label }))}
                />
                <p className="mt-2.5 rounded-[12px] bg-secondary px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
                  <span className="font-semibold text-primary">{activeStyle.label}:</span> {activeStyle.hint}
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-separator px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile tone="success">
                    <ShieldCheck />
                  </IconTile>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-primary">Only answer from your PDFs</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      {prefs.strict_grounding
                        ? "Strict grounding is on: if your documents don't contain the answer, the assistant says so instead of guessing."
                        : "Strict grounding is off: when evidence is thin, the assistant may add clearly labeled general context."}
                    </p>
                  </div>
                </div>
                <Toggle
                  checked={prefs.strict_grounding}
                  onChange={(value) => void savePref({ strict_grounding: value })}
                  label="Only answer from your PDFs"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-separator px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile tone="accent">
                    <FileText />
                  </IconTile>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-primary">Citation count</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      Up to <span className="font-semibold text-primary">{citationCount}</span> source passages are
                      retrieved and cited per answer. More sources give broader coverage.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 self-start sm:self-center">
                  <button
                    type="button"
                    aria-label="Fewer citations"
                    disabled={citationCount <= MIN_CITATIONS}
                    onClick={() => void savePref({ citation_count: citationCount - 1 })}
                    className="press grid size-9 place-items-center rounded-full bg-fill text-primary transition-colors hover:bg-fill-strong disabled:opacity-40"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="w-11 text-center text-[16px] font-bold text-primary tabular" aria-live="polite">
                    {citationCount}
                  </span>
                  <button
                    type="button"
                    aria-label="More citations"
                    disabled={citationCount >= MAX_CITATIONS}
                    onClick={() => void savePref({ citation_count: citationCount + 1 })}
                    className="press grid size-9 place-items-center rounded-full bg-fill text-primary transition-colors hover:bg-fill-strong disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-separator px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile>
                    <Sparkles />
                  </IconTile>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-primary">Answer model</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      Models are configured on the server for everyone in this workspace.
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="max-w-[220px] truncate text-[13.5px] font-semibold text-primary">
                    {health?.ai_mode === "provider"
                      ? health.llm_model || "Provider model"
                      : "Local grounded composer"}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-faint">
                    {health?.ai_mode === "provider" ? "OpenAI-compatible provider" : "Runs without API keys"}
                  </p>
                </div>
              </div>
            </SettingsCard>
          </section>

          {/* ============================================================ Security */}
          <section aria-labelledby="security-heading">
            <SectionTitle id="security" title="Security" subtitle="Two-factor authentication, password, active sessions, and signed-in devices" />
            <div className="space-y-3.5">
              <EmailVerificationCard />
              <TwoFactorCard />
              <QuickLinksCard />
              <SettingsCard>
                <form onSubmit={(event) => void handleChangePassword(event)} className="px-4 py-4 sm:px-5">
                  <div className="flex items-start gap-3">
                    <IconTile>
                      <KeyRound />
                    </IconTile>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-primary">Change password</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                        Use at least 8 characters with a letter and a number. Updating your password signs out your
                        other devices.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <FormField label="Current password" htmlFor="pw-current">
                        <PasswordInput
                          id="pw-current"
                          value={currentPw}
                          onChange={(value) => {
                            setCurrentPw(value);
                            if (pwError) setPwError(null);
                          }}
                          placeholder="Enter your current password"
                          autoComplete="current-password"
                          disabled={pwBusy}
                        />
                      </FormField>
                    </div>
                    <FormField label="New password" htmlFor="pw-new">
                      <PasswordInput
                        id="pw-new"
                        value={newPw}
                        onChange={(value) => {
                          setNewPw(value);
                          if (pwError) setPwError(null);
                        }}
                        placeholder="At least 8 characters"
                        autoComplete="new-password"
                        disabled={pwBusy}
                      />
                    </FormField>
                    <FormField label="Confirm new password" htmlFor="pw-confirm">
                      <PasswordInput
                        id="pw-confirm"
                        value={confirmPw}
                        onChange={(value) => {
                          setConfirmPw(value);
                          if (pwError) setPwError(null);
                        }}
                        placeholder="Repeat the new password"
                        autoComplete="new-password"
                        disabled={pwBusy}
                        invalid={Boolean(confirmPw) && confirmPw !== newPw}
                      />
                    </FormField>
                    {newPw ? (
                      <div className="sm:col-span-2">
                        <StrengthMeter password={newPw} />
                      </div>
                    ) : null}
                  </div>

                  {pwError ? (
                    <p
                      role="alert"
                      className="mt-3.5 rounded-[12px] border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium leading-snug text-danger"
                    >
                      {pwError}
                    </p>
                  ) : null}

                  <div className="mt-4 flex justify-end">
                    <Button type="submit" loading={pwBusy} disabled={!currentPw || !newPw || !confirmPw}>
                      Update password
                    </Button>
                  </div>
                </form>
              </SettingsCard>

              <SettingsCard>
                <div className="flex items-center justify-between gap-3 border-b border-separator px-4 py-3.5 sm:px-5">
                  <div className="flex items-start gap-3">
                    <IconTile>
                      <Monitor />
                    </IconTile>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-primary">Active sessions</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                        Browsers and devices currently signed in to your account. Revoke anything you don&apos;t recognize.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadSessions(true)}
                    disabled={sessionsLoading}
                    aria-label="Refresh sessions"
                    title="Refresh sessions"
                    className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary disabled:opacity-40"
                  >
                    <RefreshCw className={cn("size-4", sessionsLoading && "animate-spin")} />
                  </button>
                </div>

                {sessionsLoading && sessions.length === 0 ? (
                  <div className="space-y-2 px-4 py-4 sm:px-5">
                    {[0, 1].map((index) => (
                      <div key={index} className="flex items-center gap-3">
                        <div className="shimmer size-9 rounded-[11px]" />
                        <div className="flex-1">
                          <div className="shimmer h-3.5 w-1/3 rounded" />
                          <div className="shimmer mt-2 h-3 w-2/3 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : sessionsError && sessions.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 px-4 py-7 text-center sm:px-5">
                    <CircleAlert className="size-5 text-danger" />
                    <div>
                      <p className="text-[13.5px] font-semibold text-primary">Couldn&apos;t load your sessions</p>
                      <p className="mt-0.5 text-[12.5px] text-muted">{sessionsError}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => void loadSessions()}>
                      Try again
                    </Button>
                  </div>
                ) : sessions.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[13px] text-muted sm:px-5">No active sessions found.</p>
                ) : (
                  <div className="divide-y divide-separator">
                    {sessions.map((session) => {
                      const mobile = isMobileUserAgent(session.user_agent);
                      const busy = revokingId === session.id;
                      return (
                        <div
                          key={session.id}
                          className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <IconTile tone={session.is_current ? "success" : "default"}>
                              {mobile ? <Smartphone /> : <Monitor />}
                            </IconTile>
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold text-primary">
                                <span className="truncate">{session.device_label || "Unknown device"}</span>
                                {session.is_current ? <Badge tone="success">This device</Badge> : null}
                              </p>
                              <p className="mt-0.5 truncate text-[12.5px] text-muted" title={session.user_agent || undefined}>
                                {session.user_agent || "Unknown browser"}
                                {session.ip_address ? ` · ${session.ip_address}` : ""}
                              </p>
                              <p className="mt-0.5 text-[11.5px] text-faint">
                                Active {formatRelative(session.last_used_at || session.created_at) || "just now"}
                                {session.created_at ? ` · Signed in ${formatRelative(session.created_at)}` : ""}
                              </p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant={session.is_current ? "secondary" : "danger-soft"}
                            loading={busy}
                            disabled={revokingId !== null && !busy}
                            leftIcon={session.is_current ? <LogOut className="size-3.5" /> : undefined}
                            onClick={() => void handleRevoke(session)}
                            className="self-start sm:self-center"
                          >
                            {session.is_current ? "Sign out" : "Revoke"}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </SettingsCard>
            </div>
          </section>

          {/* ============================================================ Data & Privacy */}
          <section aria-labelledby="data-heading">
            <SectionTitle id="data" title="Data & privacy" subtitle="Storage, exports, and everything that lives in your workspace" />
            <div className="space-y-3.5">
              <SettingsCard>
                <div className="px-4 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <IconTile tone="accent">
                        <HardDrive />
                      </IconTile>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-primary">Storage</p>
                        <p className="mt-0.5 text-[12.5px] text-muted">
                          {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
                          <span className="mx-1.5 text-faint">·</span>
                          {storagePct}% of your quota
                        </p>
                      </div>
                    </div>
                    <Badge tone={storagePct >= 90 ? "danger" : storagePct >= 75 ? "warning" : "accent"}>
                      {formatBytes(Math.max(0, quotaBytes - usedBytes))} free
                    </Badge>
                  </div>
                  <ProgressBar value={storagePct} tone={storageTone} className="mt-3.5 h-2" />
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      {
                        label: "Documents",
                        value: kpis ? formatNumber(kpis.documents_total) : "—",
                        hint: kpis ? `${formatNumber(kpis.documents_ready)} ready` : "PDFs in library",
                      },
                      {
                        label: "Pages indexed",
                        value: kpis ? formatNumber(kpis.pages_indexed) : "—",
                        hint: kpis ? pluralize(kpis.chunks_total, "chunk") : "searchable text",
                      },
                      {
                        label: "Conversations",
                        value: kpis ? formatNumber(kpis.conversations_total) : "—",
                        hint: "all chats",
                      },
                      {
                        label: "Saved answers",
                        value: kpis ? formatNumber(kpis.saved_total) : "—",
                        hint: "in your notebook",
                      },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-[14px] bg-secondary px-3.5 py-3">
                        <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">{stat.label}</p>
                        <p className="mt-1 text-[19px] font-bold leading-none tracking-[-0.02em] text-primary tabular">
                          {stat.value}
                        </p>
                        <p className="mt-1.5 truncate text-[11.5px] text-muted">{stat.hint}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </SettingsCard>

              <SettingsCard>
                <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconTile>
                      <Download />
                    </IconTile>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-primary">Export all data</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                        Download a JSON archive with your profile, PDF metadata, collections, conversations with
                        citations, and saved answers.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={exportingData}
                    leftIcon={<Download className="size-3.5" />}
                    onClick={() => void handleExportData()}
                    className="self-start sm:self-center"
                  >
                    {exportingData ? "Preparing…" : "Export JSON"}
                  </Button>
                </div>

                <div className="flex flex-col gap-3 border-t border-separator px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconTile>
                      <Trash2 />
                    </IconTile>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-primary">Delete all chats</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                        Permanently remove every conversation and message. Saved answers stay in your notebook, but lose
                        their link to the original chat. Your PDFs and collections are kept.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="danger-soft"
                    size="sm"
                    leftIcon={<Trash2 className="size-3.5" />}
                    disabled={conversationsTotal === 0}
                    title={conversationsTotal === 0 ? "You don't have any conversations to delete" : undefined}
                    onClick={() => setDeleteChatsOpen(true)}
                    className="self-start sm:self-center"
                  >
                    Delete all chats
                  </Button>
                </div>
              </SettingsCard>

              <SettingsCard className="border border-danger/20 dark:border-danger/25">
                <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconTile tone="danger">
                      <UserX />
                    </IconTile>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-danger">Delete account</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                        Permanently delete your account along with every PDF, collection, conversation, saved answer,
                        and active session. This action cannot be undone.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<UserX className="size-3.5" />}
                    onClick={() => setDeleteAccountOpen(true)}
                    className="self-start sm:self-center"
                  >
                    Delete account
                  </Button>
                </div>
              </SettingsCard>
            </div>
          </section>

          {/* ============================================================ System */}
          <section aria-labelledby="system-heading">
            <SectionTitle id="system" title="System" subtitle="Runtime status for this PDFChat deployment" />
            <SettingsCard>
              <div className="flex items-center justify-between gap-3 border-b border-separator px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-3">
                  <IconTile tone={health ? "success" : healthError ? "danger" : "default"}>
                    <Server />
                  </IconTile>
                  <div>
                    <p className="flex items-center gap-2 text-[14px] font-semibold text-primary">
                      Service status
                      {health ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                          <span className="size-1.5 rounded-full bg-success" aria-hidden />
                          Operational
                        </span>
                      ) : healthError ? (
                        <Badge tone="danger">Unreachable</Badge>
                      ) : (
                        <Badge tone="gray">Checking…</Badge>
                      )}
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {health
                        ? `API responding normally · ${health.environment} environment`
                        : healthError
                          ? "The API health check failed."
                          : "Checking the API and its dependencies…"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadHealth()}
                  disabled={healthLoading}
                  aria-label="Refresh system status"
                  title="Refresh system status"
                  className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary disabled:opacity-40"
                >
                  <RefreshCw className={cn("size-4", healthLoading && "animate-spin")} />
                </button>
              </div>

              {health ? (
                <div className="divide-y divide-separator">
                  <InfoRow label="Version" value={`v${health.version}`} icon={<Activity />} />
                  <InfoRow label="Database" value={databaseLabel} icon={<Database />} />
                  <InfoRow label="File storage" value={storageLabel} icon={<HardDrive />} />
                  <InfoRow
                    label="Answer engine"
                    value={health.ai_mode === "provider" ? `Provider · ${health.llm_model || "configured model"}` : "Local grounded composer"}
                    icon={<Sparkles />}
                  />
                  <InfoRow
                    label="Embeddings"
                    value={`${health.embedding_model} · ${health.embedding_mode === "provider" ? "provider" : "local"}`}
                    icon={<FileText />}
                  />
                  <InfoRow
                    label="OCR for scanned PDFs"
                    value={
                      health.ocr_enabled ? (
                        "Enabled"
                      ) : (
                        <span className="inline-flex items-center gap-1 text-warning">
                          <TriangleAlert className="size-3.5" />
                          Not available
                        </span>
                      )
                    }
                    icon={<Type />}
                  />
                </div>
              ) : healthError && !healthLoading ? (
                <div className="flex flex-col items-center gap-3 px-4 py-7 text-center sm:px-5">
                  <p className="text-[13px] text-muted">{healthError}</p>
                  <Button size="sm" variant="secondary" onClick={() => void loadHealth()}>
                    Check again
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2.5 px-4 py-7 text-muted sm:px-5">
                  <Loader2 className="size-4 animate-spin text-accent" />
                  <span className="text-[13px] font-medium">Loading system status…</span>
                </div>
              )}
            </SettingsCard>
            <p className="mt-3 px-1 text-[12px] leading-relaxed text-faint">
              PDFChat runs fully self-hosted. AI provider keys, database, and file storage are configured through server
              environment variables — see the README for details.
            </p>
          </section>
        </div>
      </div>

      {/* Delete all chats confirmation */}
      <ConfirmDialog
        open={deleteChatsOpen}
        onClose={() => setDeleteChatsOpen(false)}
        title="Delete all conversations?"
        description={
          <>
            This permanently deletes{" "}
            <span className="font-semibold text-primary">
              {conversationsTotal === null ? "all of your" : pluralize(conversationsTotal, "conversation")}
            </span>{" "}
            and every message in them. Saved answers stay in your notebook, but lose their link to the original chat.
            Your PDFs and collections are not affected.
          </>
        }
        confirmLabel="Delete all chats"
        tone="danger"
        onConfirm={handleDeleteAllChats}
      />

      {/* Delete account confirmation */}
      <ConfirmDialog
        open={deleteAccountOpen}
        onClose={closeDeleteAccount}
        title="Delete your account?"
        description="This permanently removes everything in your workspace. There is no way to recover it."
        confirmLabel="Permanently delete"
        tone="danger"
        confirmDisabled={!deletePassword}
        onConfirm={handleDeleteAccount}
      >
        <div className="space-y-3">
          <ul className="space-y-1.5 rounded-[14px] bg-danger-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-secondary">
            {[
              "All PDFs, collections, and indexed text",
              "Every conversation, message, and citation",
              "All saved answers and active sessions",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-danger" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div>
            <label htmlFor="delete-account-password" className="mb-1.5 block text-[13px] font-medium text-muted">
              Enter your password to confirm
            </label>
            <PasswordInput
              id="delete-account-password"
              value={deletePassword}
              onChange={(value) => {
                setDeletePassword(value);
                if (deleteError) setDeleteError(null);
              }}
              placeholder="Your current password"
              autoComplete="current-password"
              invalid={Boolean(deleteError)}
            />
          </div>
          {deleteError ? (
            <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-[12.5px] font-medium text-danger">
              {deleteError}
            </p>
          ) : null}
          <p className="text-[12px] leading-relaxed text-faint">
            Tip: use <span className="font-semibold text-muted">Export all data</span> first if you want a copy of
            your conversations and saved answers.
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import {
  Bookmark,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  FileText,
  Info,
  LogOut,
  Moon,
  RefreshCw,
  Settings as SettingsIcon,
  Sun,
  TriangleAlert,
  X,
  CircleAlert,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "@/components/providers/auth-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload, type AppNotification } from "@/components/providers/upload-provider";
import { FloatingPanel } from "@/components/ui/menu";
import { cn, formatRelative } from "@/lib/format";
import { SearchTrigger, useCommandPalette } from "@/components/layout/command-palette";
import { UserAvatar } from "@/components/layout/user-avatar";

function NotificationIcon({ tone }: { tone: AppNotification["tone"] }) {
  const cls = "size-[18px]";
  if (tone === "success") return <CheckCircle2 className={cn(cls, "text-success")} />;
  if (tone === "error") return <CircleAlert className={cn(cls, "text-danger")} />;
  if (tone === "warning") return <TriangleAlert className={cn(cls, "text-warning")} />;
  return <Info className={cn(cls, "text-accent")} />;
}

function NotificationsMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const {
    notifications,
    unreadCount,
    markNotificationsRead,
    clearNotifications,
    dismissNotification,
    retryFromNotification,
  } = useUpload();

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && unreadCount > 0) markNotificationsRead();
  };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className="press relative grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary"
      >
        <Bell className="size-[18px]" strokeWidth={2} />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 grid min-w-[16px] place-items-center rounded-full bg-danger px-1 text-[9.5px] font-bold leading-4 text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>
      <FloatingPanel
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        width={360}
        align="end"
        estimateHeight={420}
        className="p-0"
      >
        <div className="flex items-center justify-between border-b border-separator px-4 py-3">
          <div>
            <p className="text-[14.5px] font-semibold text-primary">Notifications</p>
            <p className="text-[12px] text-muted">Indexing and upload updates</p>
          </div>
          {notifications.length > 0 ? (
            <button
              type="button"
              onClick={clearNotifications}
              className="press rounded-full px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent-soft"
            >
              Clear all
            </button>
          ) : null}
        </div>
        <div className="thin-scrollbar max-h-[min(60dvh,380px)] overflow-y-auto p-1.5">
          <AnimatePresence initial={false}>
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-9 text-center">
                <span className="mb-3 grid size-11 place-items-center rounded-[14px] bg-fill text-faint">
                  <BellOff className="size-5" />
                </span>
                <p className="text-[13.5px] font-semibold text-primary">You&apos;re all caught up</p>
                <p className="mt-1 max-w-[230px] text-[12.5px] leading-relaxed text-muted">
                  When a PDF finishes indexing — or needs attention — you&apos;ll see it here.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.16 }}
                  className="group relative flex items-start gap-2.5 rounded-[12px] px-2.5 py-2.5 transition-colors hover:bg-fill/60"
                >
                  <span className="mt-0.5 shrink-0">
                    <NotificationIcon tone={item.tone} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold leading-snug text-primary">{item.title}</p>
                    <p className="mt-0.5 break-words text-[12.5px] leading-snug text-muted">{item.message}</p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <span className="text-[11.5px] text-faint">
                        {formatRelative(new Date(item.createdAt).toISOString())}
                      </span>
                      {item.retryItemId ? (
                        <button
                          type="button"
                          onClick={() => void retryFromNotification(item.id)}
                          className="press inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent"
                        >
                          <RefreshCw className="size-3" />
                          Retry
                        </button>
                      ) : null}
                      {item.documentId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            router.push(`/library?doc=${item.documentId}`);
                          }}
                          className="press inline-flex items-center gap-1 rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-semibold text-muted hover:text-primary"
                        >
                          <FileText className="size-3" />
                          View PDF
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => dismissNotification(item.id)}
                    className="press grid size-6 shrink-0 place-items-center rounded-full text-faint opacity-70 transition-colors hover:bg-fill hover:text-primary sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </FloatingPanel>
    </>
  );
}

function AvatarMenu() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { toggleTheme, resolvedTheme } = useTheme();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      toast.success("Signed out", "See you soon!");
      router.replace("/login");
    } finally {
      setSigningOut(false);
      setOpen(false);
    }
  };

  const Row = ({
    icon,
    label,
    onClick,
    tone = "default",
    hint,
  }: {
    icon: React.ReactNode;
    label: string;
    onClick: () => void;
    tone?: "default" | "danger";
    hint?: string;
  }) => (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={signingOut && tone === "danger"}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors disabled:opacity-50",
        tone === "danger" ? "text-danger hover:bg-danger-soft" : "text-primary hover:bg-fill",
      )}
    >
      <span className={cn("[&>svg]:size-4", tone === "danger" ? "text-danger" : "text-muted")}>{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {hint ? <span className="text-[11.5px] text-faint">{hint}</span> : null}
    </button>
  );

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="press inline-flex items-center gap-1.5 rounded-full p-0.5 pr-1 transition-colors hover:bg-fill/70"
      >
        <UserAvatar user={user} size="md" />
        <ChevronDown className="hidden size-3.5 text-faint sm:block" />
      </button>
      <FloatingPanel
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        width={252}
        align="end"
        estimateHeight={320}
      >
        <div className="flex items-center gap-3 px-2.5 pb-2.5 pt-1.5">
          <UserAvatar user={user} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold leading-snug text-primary">{user.full_name}</p>
            <p className="truncate text-[12px] text-muted">{user.email}</p>
          </div>
        </div>
        <div className="mx-2 mb-1.5 h-px bg-separator" />
        <Row icon={<SettingsIcon />} label="Settings" onClick={() => go("/settings")} />
        <Row icon={<Bookmark />} label="Saved answers" onClick={() => go("/saved")} />
        <Row
          icon={resolvedTheme === "dark" ? <Sun /> : <Moon />}
          label={resolvedTheme === "dark" ? "Light appearance" : "Dark appearance"}
          onClick={() => {
            toggleTheme();
            setOpen(false);
          }}
        />
        <div className="mx-2 my-1.5 h-px bg-separator" />
        <Row icon={<LogOut />} label={signingOut ? "Signing out…" : "Sign out"} tone="danger" onClick={() => void handleLogout()} />
      </FloatingPanel>
    </>
  );
}

/** Header action cluster: search (⌘K), notifications bell, and account avatar menu. */
export function HeaderActions({ className }: { className?: string }) {
  const { open } = useCommandPalette();
  return (
    <div className={cn("flex items-center gap-1 sm:gap-1.5", className)}>
      <SearchTrigger className="mr-1 hidden sm:inline-flex" />
      <button
        type="button"
        onClick={open}
        aria-label="Search"
        className="press grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fill hover:text-primary sm:hidden"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.2-3.2" />
        </svg>
      </button>
      <NotificationsMenu />
      <AvatarMenu />
    </div>
  );
}

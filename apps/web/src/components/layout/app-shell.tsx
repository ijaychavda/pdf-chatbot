"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Bookmark,
  Brain,
  Building2,
  GitCompareArrows,
  GraduationCap,
  HardDrive,
  History,
  House,
  KeyRound,
  Layers,
  LayoutDashboard,
  Library,
  LogOut,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search as SearchIcon,
  Settings as SettingsIcon,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatBytes, firstName } from "@/lib/format";
import type { CollectionOut } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { BrandLockup, BrandMark } from "@/components/ui/brand";
import { ProgressBar } from "@/components/ui/status-badge";
import { Kbd } from "@/components/ui/feedback";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { CollectionDialog } from "@/components/collections/collection-dialog";
import { HeaderActions } from "@/components/layout/header-actions";
import { StatusBanner } from "@/components/layout/status-banner";
import { UserAvatar } from "@/components/layout/user-avatar";

const COLLAPSE_KEY = "pdfchat:sidebar-collapsed";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Library", icon: Library },
  { href: "/quiz", label: "Quiz", icon: GraduationCap },
  { href: "/flashcards", label: "Flashcards", icon: Layers },
  { href: "/study", label: "Study hub", icon: Brain },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
  { href: "/search", label: "Search", icon: SearchIcon },
  { href: "/history", label: "History", icon: History },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/workspaces", label: "Workspaces", icon: Building2 },
  { href: "/developer", label: "Developer", icon: KeyRound },
] as const;

const MOBILE_TABS = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/library", label: "Library", icon: Library },
  { href: "/chat", label: "Chat", icon: MessageSquareText },
  { href: "/quiz", label: "Quiz", icon: GraduationCap },
  { href: "/history", label: "History", icon: History },
  { href: "/saved", label: "Saved", icon: Bookmark },
] as const;

function navItemActive(pathname: string, href: string): boolean {
  if (href === "/library") return pathname === "/library" || pathname.startsWith("/collections/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Sidebar({
  pathname,
  collapsed,
  onToggleCollapsed,
  collections,
  storage,
  onNewCollection,
}: {
  pathname: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  collections: CollectionOut[];
  storage: { used: number; quota: number } | null;
  onNewCollection: () => void;
}) {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out", "See you soon!");
    router.replace("/login");
  };

  const pct = storage && storage.quota > 0 ? Math.min(100, (storage.used / storage.quota) * 100) : 0;
  const isStaff = Boolean(user && ["moderator", "admin", "super_admin"].includes(user.role));
  const navItems = isStaff
    ? [...NAV_ITEMS, { href: "/admin", label: "Admin Console", icon: ShieldCheck }]
    : NAV_ITEMS;

  return (
    <aside
      className={cn(
        "app-shell-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-separator bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150 transition-[width] duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)] lg:flex",
        collapsed ? "w-[84px]" : "w-[268px]",
      )}
      aria-label="Main navigation"
    >
      {/* Brand + collapse */}
      <div className={cn("flex items-center pt-5", collapsed ? "justify-center px-2" : "justify-between px-5")}>
        <Link
          href="/dashboard"
          className="press rounded-[12px] outline-none"
          aria-label="PDFChat home"
        >
          {collapsed ? <BrandMark className="size-10" /> : <BrandLockup />}
        </Link>
        {!collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="press grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
          >
            <PanelLeftClose className="size-[17px]" />
          </button>
        ) : null}
      </div>
      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="press mx-auto mt-3 grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
        >
          <PanelLeftOpen className="size-[17px]" />
        </button>
      ) : null}

      {/* New chat */}
      <div className={cn("mt-4", collapsed ? "px-3" : "px-4")}>
        {collapsed ? (
          <Link
            href="/chat"
            title="New Chat"
            aria-label="New Chat"
            className={cn(
              "press grid size-11 place-items-center rounded-[14px] bg-accent text-on-accent shadow-[0_2px_8px_rgba(0,122,255,0.3)] transition-colors hover:bg-accent-hover",
              pathname === "/chat" && "ring-2 ring-accent/40 ring-offset-2 ring-offset-canvas",
            )}
          >
            <Plus className="size-5" strokeWidth={2.5} />
          </Link>
        ) : (
          <Link
            href="/chat"
            className="press flex h-11 items-center gap-2.5 rounded-[14px] bg-accent px-3.5 text-[14.5px] font-semibold text-on-accent shadow-[0_2px_8px_rgba(0,122,255,0.26),inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors hover:bg-accent-hover"
          >
            <Plus className="size-[18px]" strokeWidth={2.5} />
            <span className="flex-1">New Chat</span>
            <Kbd className="border-white/20 bg-white/15 text-white/90">⌘N</Kbd>
          </Link>
        )}
      </div>

      {/* Scrollable nav */}
      <div className="thin-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <nav className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = navItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press flex items-center rounded-[12px] text-[14.5px] font-medium transition-colors",
                  collapsed ? "h-11 justify-center" : "gap-3 px-3 py-2.5",
                  active ? "bg-accent-soft text-accent" : "text-muted hover:bg-fill hover:text-primary",
                )}
              >
                <Icon className="size-[19px] shrink-0" strokeWidth={active ? 2.3 : 2} />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        {/* Collections */}
        <div className="mt-6">
          {collapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              <span className="mb-0.5 h-px w-8 bg-separator" aria-hidden />
              {collections.slice(0, 8).map((collection) => (
                <Link
                  key={collection.id}
                  href={`/collections/${collection.id}`}
                  title={`${collection.name} · ${collection.document_count} PDFs`}
                  className={cn(
                    "press rounded-[10px] p-1 transition-colors hover:bg-fill",
                    pathname === `/collections/${collection.id}` && "bg-fill",
                  )}
                >
                  <CollectionGlyph color={collection.color} icon={collection.icon} size="sm" />
                </Link>
              ))}
              <button
                type="button"
                onClick={onNewCollection}
                aria-label="New collection"
                title="New collection"
                className="press grid size-8 place-items-center rounded-[9px] border border-dashed border-separator-strong text-faint transition-colors hover:border-accent hover:text-accent"
              >
                <Plus className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-3 pb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-faint">Collections</span>
                <button
                  type="button"
                  onClick={onNewCollection}
                  aria-label="New collection"
                  title="New collection"
                  className="press grid size-6 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-accent"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              {collections.length === 0 ? (
                <button
                  type="button"
                  onClick={onNewCollection}
                  className="press mx-1 flex w-[calc(100%-8px)] items-center gap-2.5 rounded-[11px] border border-dashed border-separator-strong px-3 py-2 text-left text-[13px] font-medium text-faint transition-colors hover:border-accent/60 hover:text-accent"
                >
                  <Plus className="size-4 shrink-0" />
                  Create a collection
                </button>
              ) : (
                <div className="space-y-0.5">
                  {collections.map((collection) => {
                    const active = pathname === `/collections/${collection.id}`;
                    return (
                      <Link
                        key={collection.id}
                        href={`/collections/${collection.id}`}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "press flex items-center gap-2.5 rounded-[11px] px-2 py-1.5 text-[13.5px] font-medium transition-colors",
                          active ? "bg-fill text-primary" : "text-muted hover:bg-fill/60 hover:text-primary",
                        )}
                      >
                        <CollectionGlyph color={collection.color} icon={collection.icon} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{collection.name}</span>
                        <span className="shrink-0 text-[11.5px] tabular text-faint">{collection.document_count}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom: storage + settings + user */}
      <div className={cn("border-t border-separator pt-3", collapsed ? "px-3 pb-3" : "px-4 pb-4")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/settings"
              title={`Settings${storage ? ` · ${formatBytes(storage.used)} of ${formatBytes(storage.quota)} used` : ""}`}
              aria-label="Settings"
              className={cn(
                "press grid size-10 place-items-center rounded-full transition-colors",
                pathname === "/settings" ? "bg-accent-soft text-accent" : "text-muted hover:bg-fill hover:text-primary",
              )}
            >
              <SettingsIcon className="size-[19px]" />
            </Link>
            <Link href="/settings" title={user?.full_name} aria-label="Account settings" className="press rounded-full">
              <UserAvatar user={user} size="sm" />
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-2.5 rounded-[14px] bg-fill/60 px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                  <HardDrive className="size-3.5" />
                  Storage
                </span>
                <span className="text-[11.5px] font-semibold tabular text-faint">{Math.round(pct)}%</span>
              </div>
              <ProgressBar value={pct} tone={pct >= 90 ? "danger" : pct >= 75 ? "warning" : "accent"} className="h-1.5" />
              <p className="mt-1.5 text-[11.5px] tabular text-faint">
                {storage ? `${formatBytes(storage.used)} of ${formatBytes(storage.quota)} used` : "Calculating usage…"}
              </p>
            </div>
            <Link
              href="/settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              className={cn(
                "press flex items-center gap-3 rounded-[12px] px-3 py-2 text-[14px] font-medium transition-colors",
                pathname === "/settings" ? "bg-accent-soft text-accent" : "text-muted hover:bg-fill hover:text-primary",
              )}
            >
              <SettingsIcon className="size-[18px]" />
              Settings
            </Link>
            <div className="mt-2 flex items-center gap-2.5 border-t border-separator px-1 pt-3">
              <Link href="/settings" className="press shrink-0 rounded-full" aria-label="Account settings">
                <UserAvatar user={user} size="md" />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-primary">
                  {firstName(user?.full_name || "") !== "there" ? user?.full_name : "Your account"}
                </p>
                <p className="truncate text-[11.5px] leading-tight text-faint">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sign out"
                title="Sign out"
                className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

function MobileTopBar() {
  return (
    <header className="ios-glass-strong sticky top-0 z-40 flex h-14 items-center justify-between border-x-0 border-t-0 px-4 lg:hidden">
      <Link href="/dashboard" className="press rounded-[10px]" aria-label="PDFChat home">
        <BrandLockup subtitle="Chat with your PDFs" />
      </Link>
      <HeaderActions />
    </header>
  );
}

function MobileTabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden"
      aria-label="Primary"
    >
      <div className="ios-glass-strong pointer-events-auto mx-auto grid h-[60px] max-w-[520px] grid-cols-6 items-stretch gap-0.5 rounded-[24px] px-1.5 shadow-float">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = navItemActive(pathname, tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className="press flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[16px] outline-none"
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition-colors",
                  active ? "bg-accent-soft text-accent" : "text-muted",
                )}
              >
                <Icon className="size-[19px]" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span
                className={cn(
                  "text-[10.5px] font-semibold leading-none tracking-[0.005em]",
                  active ? "text-accent" : "text-muted",
                )}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const { user } = useAuth();
  const { dataVersion } = useUpload();
  const isChat = pathname.startsWith("/chat");
  const [collapsed, setCollapsed] = useState(false);
  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [storage, setStorage] = useState<{ used: number; quota: number } | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      // ignore storage access errors
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const refreshSidebar = useCallback(async () => {
    const [collectionsRes, summaryRes] = await Promise.allSettled([api.collections.list(), api.dashboard.summary()]);
    if (collectionsRes.status === "fulfilled") setCollections(collectionsRes.value.items);
    if (summaryRes.status === "fulfilled") {
      const kpis = summaryRes.value.kpis;
      setStorage({ used: kpis.storage_used_bytes, quota: kpis.storage_quota_bytes });
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void refreshSidebar();
  }, [user, pathname, dataVersion, refreshSidebar]);

  return (
    <div className="app-shell-root min-h-dvh bg-canvas">
      <StatusBanner />
      {!isChat ? (
        <Sidebar
          pathname={pathname}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          collections={collections}
          storage={storage}
          onNewCollection={() => setCollectionDialogOpen(true)}
        />
      ) : null}
      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[padding] duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)]",
          !isChat && (collapsed ? "lg:pl-[84px]" : "lg:pl-[268px]"),
        )}
      >
        {!isChat ? <MobileTopBar /> : null}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
      <MobileTabBar pathname={pathname} />
      <CollectionDialog
        open={collectionDialogOpen}
        onClose={() => setCollectionDialogOpen(false)}
        onSaved={(collection) => {
          setCollections((prev) => [...prev.filter((item) => item.id !== collection.id), collection]);
          void refreshSidebar();
        }}
      />
    </div>
  );
}

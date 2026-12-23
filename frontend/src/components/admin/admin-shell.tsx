"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Building2,
  FileText,
  LayoutDashboard,
  ListChecks,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/format";
import { useAuth } from "@/components/providers/auth-provider";
import { BrandLockup, BrandMark } from "@/components/ui/brand";
import { HeaderActions } from "@/components/layout/header-actions";
import { StatusBanner } from "@/components/layout/status-banner";

const COLLAPSE_KEY = "pdfchat:admin-sidebar-collapsed";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users, exact: false },
  { href: "/admin/content", label: "Content", icon: FileText, exact: false },
  { href: "/admin/jobs", label: "Jobs & Storage", icon: ListChecks, exact: false },
  { href: "/admin/ai", label: "AI & RAG", icon: Sparkles, exact: false },
  { href: "/admin/plans", label: "Plans & Flags", icon: SlidersHorizontal, exact: false },
  { href: "/admin/platform", label: "Platform", icon: Building2, exact: false },
  { href: "/admin/system", label: "System", icon: Server, exact: false },
  { href: "/admin/security", label: "Security", icon: ShieldCheck, exact: false },
] as const;

function navActive(pathname: string, href: string, exact: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarBody({
  pathname,
  collapsed,
  onNavigate,
}: {
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { user } = useAuth();
  return (
    <>
      <div className={cn("flex items-center pt-5", collapsed ? "justify-center px-2" : "px-5")}>
        <Link href="/admin" onClick={onNavigate} className="press rounded-[12px] outline-none" aria-label="Admin Console home">
          {collapsed ? <BrandMark className="size-10" /> : <BrandLockup subtitle="Admin Console" />}
        </Link>
      </div>

      <div className={cn("mt-6 min-h-0 flex-1 overflow-y-auto thin-scrollbar", collapsed ? "px-2" : "px-3")}>
        {!collapsed ? (
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-faint">
            Administration
          </p>
        ) : null}
        <nav className="space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = navActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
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
      </div>

      <div className={cn("border-t border-separator pt-3", collapsed ? "px-2 pb-3" : "px-4 pb-4")}>
        <Link
          href="/dashboard"
          onClick={onNavigate}
          title={collapsed ? "Back to Workspace" : undefined}
          className={cn(
            "press flex items-center rounded-[12px] text-[13.5px] font-semibold text-muted transition-colors hover:bg-fill hover:text-primary",
            collapsed ? "h-11 justify-center" : "gap-2.5 px-3 py-2.5",
          )}
        >
          <ArrowLeft className="size-[18px] shrink-0" />
          {!collapsed ? <span className="truncate">Back to Workspace</span> : null}
        </Link>
        {!collapsed ? (
          <div className="mt-2 px-3">
            <p className="truncate text-[12px] font-semibold text-primary">{user?.full_name}</p>
            <p className="truncate text-[11.5px] text-faint">{user?.email}</p>
          </div>
        ) : null}
      </div>
    </>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      // ignore storage access errors
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeLabel =
    ADMIN_NAV.find((item) => navActive(pathname, item.href, item.exact))?.label ?? "Admin Console";

  return (
    <div className="app-shell-root min-h-dvh bg-canvas">
      <StatusBanner />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "app-shell-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-separator bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150 transition-[width] duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)] lg:flex",
          collapsed ? "w-[84px]" : "w-[268px]",
        )}
        aria-label="Admin navigation"
      >
        {!collapsed ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="press absolute right-4 top-6 grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
          >
            <PanelLeftClose className="size-[17px]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="press mx-auto mt-3 grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
          >
            <PanelLeftOpen className="size-[17px]" />
          </button>
        )}
        <SidebarBody pathname={pathname} collapsed={collapsed} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <div
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside
            className="absolute inset-y-0 left-0 z-10 flex w-[280px] max-w-[85vw] flex-col bg-surface shadow-pop"
            aria-label="Admin navigation"
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="press absolute right-3 top-5 grid size-9 place-items-center rounded-full text-faint hover:bg-fill hover:text-primary"
            >
              <X className="size-[18px]" />
            </button>
            <SidebarBody pathname={pathname} collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[padding] duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)]",
          collapsed ? "lg:pl-[84px]" : "lg:pl-[268px]",
        )}
      >
        <header className="ios-glass-strong sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-x-0 border-t-0 px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin navigation"
              className="press grid size-9 place-items-center rounded-full text-muted hover:bg-fill hover:text-primary lg:hidden"
            >
              <Menu className="size-[19px]" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
                Admin Console
              </p>
              <p className="truncate text-[15px] font-semibold leading-tight text-primary">{activeLabel}</p>
            </div>
          </div>
          <HeaderActions />
        </header>
        <main id="main-content" className="flex min-h-0 flex-1 flex-col">
          {children}
        </main>
      </div>
    </div>
  );
}

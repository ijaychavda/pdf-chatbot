"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  History as HistoryIcon,
  LayoutDashboard,
  Library,
  LogOut,
  MessageSquarePlus,
  PanelLeftClose,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatRelative, groupByDate, pluralize } from "@/lib/format";
import type { ConversationCard } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";
import { BrandLockup } from "@/components/ui/brand";
import { Kbd, Skeleton } from "@/components/ui/feedback";
import { UserAvatar } from "@/components/layout/user-avatar";

interface HistoryRailProps {
  activeId: string;
  /** Bump to reload the list (new conversation, rename, pin, archive, delete…). */
  refreshKey?: number;
  onCollapse?: () => void;
  className?: string;
}

const FOOTER_LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Library", icon: Library },
  { href: "/history", label: "History", icon: HistoryIcon },
  { href: "/saved", label: "Saved", icon: Bookmark },
] as const;

export function HistoryRail({ activeId, refreshKey = 0, onCollapse, className }: HistoryRailProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<ConversationCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const seqRef = useRef(0);

  const load = useCallback(async (silent = false) => {
    const seq = ++seqRef.current;
    if (!silent) setLoading(true);
    try {
      const res = await api.conversations.list({ filter: "active", sort: "recent", limit: 80 });
      if (seq !== seqRef.current) return;
      setItems(res.items);
      setError(null);
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (!silent) setError(errorMessage(err));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.last_message_preview || "").toLowerCase().includes(q) ||
        (item.collection_name || "").toLowerCase().includes(q),
    );
  }, [items, search]);

  const groups = useMemo(
    () => groupByDate(filtered, (item) => item.last_msg_at || item.created_at, { pinned: true }),
    [filtered],
  );

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      toast.success("Signed out", "See you soon!");
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <aside
      className={cn(
        "flex h-full min-h-0 w-[284px] shrink-0 flex-col border-r border-separator bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150",
        className,
      )}
      aria-label="Chat history"
    >
      {/* Brand */}
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <Link href="/dashboard" className="press rounded-[12px] outline-none" aria-label="PDFChat home">
          <BrandLockup subtitle="Chat with your PDFs" />
        </Link>
        {onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Hide chat history"
            title="Hide chat history"
            className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
          >
            <PanelLeftClose className="size-[17px]" />
          </button>
        ) : null}
      </div>

      {/* New chat */}
      <div className="px-3 pb-2 pt-1">
        <Link
          href="/chat"
          className="press flex h-10 items-center gap-2.5 rounded-[13px] bg-accent px-3.5 text-[14px] font-semibold text-on-accent shadow-[0_2px_8px_var(--accent-ring),inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors hover:bg-accent-hover"
        >
          <Plus className="size-[17px]" strokeWidth={2.5} />
          <span className="flex-1">New Chat</span>
          <Kbd className="border-white/20 bg-white/15 text-white/90">⌘N</Kbd>
        </Link>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search chats…"
            aria-label="Search chats"
            className="h-9 w-full rounded-[11px] border border-transparent bg-fill/70 pl-8 pr-8 text-[13px] text-primary outline-none transition-all placeholder:text-faint focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3.5px_var(--accent-soft)]"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="press absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-faint hover:bg-fill hover:text-primary"
            >
              <X className="size-3" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Chat list */}
      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-2.5 pb-2">
        {loading && items.length === 0 ? (
          <div className="space-y-1.5 px-1 pt-1">
            {["w-[78%]", "w-[62%]", "w-[84%]", "w-[56%]", "w-[72%]", "w-[66%]", "w-[80%]"].map((width, index) => (
              <div key={index} className="flex items-center gap-2.5 rounded-[11px] px-2 py-2">
                <Skeleton className="size-7 shrink-0 rounded-[9px]" />
                <div className="min-w-0 flex-1">
                  <Skeleton className={cn("h-3.5", width)} />
                  <Skeleton className="mt-1.5 h-2.5 w-12" />
                </div>
              </div>
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="flex flex-col items-center px-3 py-8 text-center">
            <p className="text-[13px] font-semibold text-primary">Couldn&apos;t load chats</p>
            <p className="mt-1 text-[12px] leading-snug text-muted">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="press mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[12.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent"
            >
              <RefreshCw className="size-3.5" />
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-3 py-8 text-center">
            <span className="mb-2.5 grid size-10 place-items-center rounded-[13px] bg-fill text-faint">
              {search ? <Search className="size-[18px]" /> : <MessageSquarePlus className="size-[18px]" />}
            </span>
            <p className="text-[13px] font-semibold text-primary">
              {search ? "No chats match your search" : "No conversations yet"}
            </p>
            <p className="mt-1 max-w-[190px] text-[12px] leading-snug text-muted">
              {search ? "Try a different keyword." : "Ask your first question and it will show up here."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => (
              <div key={group.key}>
                <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-faint">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = item.id === activeId;
                    return (
                      <Link
                        key={item.id}
                        href={`/chat/${item.id}`}
                        aria-current={active ? "page" : undefined}
                        title={item.title}
                        className={cn(
                          "press group flex items-center gap-2.5 rounded-[11px] px-2.5 py-2 transition-colors",
                          active ? "bg-accent-soft" : "hover:bg-fill/70",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-7 shrink-0 place-items-center rounded-[9px] transition-colors",
                            active ? "bg-accent text-on-accent" : "bg-fill text-muted group-hover:text-primary",
                          )}
                        >
                          <MessageSquarePlus className="size-3.5" strokeWidth={2.2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1">
                            <span
                              className={cn(
                                "truncate text-[13px] font-semibold leading-snug",
                                active ? "text-accent" : "text-primary",
                              )}
                            >
                              {item.title}
                            </span>
                            {item.is_pinned ? (
                              <Pin className={cn("size-3 shrink-0", active ? "text-accent" : "text-faint")} />
                            ) : null}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none text-faint">
                            <span className="truncate">
                              {item.last_msg_at ? formatRelative(item.last_msg_at) : "No messages yet"}
                            </span>
                            {item.doc_count > 0 ? (
                              <>
                                <span aria-hidden>·</span>
                                <span className="shrink-0 tabular">{pluralize(item.doc_count, "PDF")}</span>
                              </>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-separator px-3 pb-3 pt-2.5">
        <nav className="grid grid-cols-2 gap-0.5" aria-label="Workspace">
          {FOOTER_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="press flex items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-fill hover:text-primary"
              >
                <Icon className="size-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-2 flex items-center gap-2 border-t border-separator px-0.5 pt-2.5">
          <Link href="/settings" className="press shrink-0 rounded-full" aria-label="Account settings">
            <UserAvatar user={user} size="sm" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold leading-tight text-primary">{user?.full_name}</p>
            <p className="truncate text-[11px] leading-tight text-faint">{user?.email}</p>
          </div>
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
          >
            <SettingsIcon className="size-4" />
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={signingOut}
            aria-label="Sign out"
            title="Sign out"
            className="press grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-50"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

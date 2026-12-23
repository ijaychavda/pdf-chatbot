"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, FileText, GraduationCap, MessageSquareText, Search as SearchIcon } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatRelative } from "@/lib/format";
import type { SearchResultItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

const SCOPES = [
  { value: "all", label: "Everything" },
  { value: "docs", label: "Documents" },
  { value: "chats", label: "Chats" },
  { value: "notes", label: "Notes" },
  { value: "quizzes", label: "Quizzes" },
] as const;

const KIND_META: Record<SearchResultItem["kind"], { label: string; icon: typeof FileText; tone: string }> = {
  doc: { label: "Document", icon: FileText, tone: "bg-accent-soft text-accent" },
  chat: { label: "Chat", icon: MessageSquareText, tone: "bg-indigo-soft text-indigo" },
  note: { label: "Note", icon: Bookmark, tone: "bg-warning-soft text-warning" },
  quiz: { label: "Quiz", icon: GraduationCap, tone: "bg-success-soft text-success" },
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [scope, setScope] = useState<(typeof SCOPES)[number]["value"]>("all");
  const [items, setItems] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) {
      setQuery(initial);
      setSubmitted(initial);
    }
  }, []);

  const run = useCallback(async (q: string, nextScope = scope) => {
    const cleaned = q.trim();
    if (!cleaned) {
      setItems([]);
      setTotal(0);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.search.global({ q: cleaned, scope: nextScope, limit: 50 });
      setItems(res.items);
      setTotal(res.total);
      setSubmitted(cleaned);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    if (!submitted) return;
    void run(submitted, scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div>
        <h1 className="text-large-title text-primary">Search</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Search across every document passage, chat answer, saved note, and quiz.
        </p>
      </div>

      <form
        className="mt-5 flex items-center gap-2 rounded-[18px] bg-surface p-2 shadow-card dark:border dark:border-white/[0.06]"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query, scope);
        }}
      >
        <span className="ml-2 grid size-8 shrink-0 place-items-center rounded-full bg-fill text-faint">
          <SearchIcon className="size-4" />
        </span>
        <input
          className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-primary outline-none placeholder:text-faint"
          placeholder="Search for a topic, number, or phrase…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        <Button type="submit" size="sm" loading={loading}>
          Search
        </Button>
      </form>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {SCOPES.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setScope(item.value)}
            className={cn(
              "press h-8 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors",
              scope === item.value ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-5 space-y-2.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-[18px] bg-surface p-4 shadow-card">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-2 h-3.5 w-11/12" />
              <Skeleton className="mt-1.5 h-3.5 w-2/3" />
            </div>
          ))
        ) : !submitted ? (
          <EmptyState
            icon={<SearchIcon />}
            title="Search your entire workspace"
            description="Try a number from a report, a project name, or a phrase you remember seeing."
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<SearchIcon />}
            title={`No matches for “${submitted}”`}
            description="Try a shorter phrase or switch the scope to Everything."
          />
        ) : (
          <>
            <p className="px-1 text-[12.5px] font-medium text-faint">
              {total} result{total === 1 ? "" : "s"} for “{submitted}”
            </p>
            {items.map((item) => {
              const meta = KIND_META[item.kind];
              const Icon = meta.icon;
              return (
                <Link
                  key={`${item.kind}-${item.id}`}
                  href={item.jump_url}
                  className="press block rounded-[18px] bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-float dark:border dark:border-white/[0.06]"
                >
                  <div className="flex items-start gap-3">
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-[11px]", meta.tone)}>
                      <Icon className="size-[17px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
                          {meta.label}
                        </span>
                        {item.created_at ? (
                          <span className="text-[11px] text-faint">· {formatRelative(item.created_at)}</span>
                        ) : null}
                      </div>
                      <h2 className="mt-0.5 truncate text-[14.5px] font-semibold text-primary">{item.title}</h2>
                      <p className="mt-0.5 text-[12px] text-muted">{item.subtitle}</p>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-secondary">{item.snippet}</p>
                    </div>
                    <ArrowUpRight className="mt-1 size-4 shrink-0 text-faint" />
                  </div>
                </Link>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

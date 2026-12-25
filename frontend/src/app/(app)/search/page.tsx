"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search as SearchIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/primitives";
import { globalSearch } from "@/lib/backend";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const run = useCallback(async (q: string) => {
    if (!q.trim()) {
      setItems([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    try {
      const res = await globalSearch(q.trim());
      setItems(res.items || []);
      setSearched(true);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void run(query), 150);
    return () => clearTimeout(t);
  }, [query, run]);

  const hrefFor = (item: Record<string, unknown>) => {
    const jump = String(item.jump_url || "/dashboard");
    if (jump.startsWith("/library")) return `/library${jump.includes("?") ? jump.slice(jump.indexOf("?")) : ""}`;
    if (jump.startsWith("/chat")) return jump;
    if (jump.startsWith("/saved")) return "/saved";
    if (jump.startsWith("/quiz/")) {
      const quizId = jump.split("/").filter(Boolean).pop();
      return quizId ? `/quiz?quizId=${encodeURIComponent(quizId)}` : "/quiz";
    }
    if (jump.startsWith("/quiz")) return "/quiz";
    return "/dashboard";
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="apple-title text-[34px] sm:text-[44px]">Global Search</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
          Search passages, chats, saved notes, and quizzes across your library.
        </p>
      </div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your workspace..."
          className="ios-input w-full rounded-full py-2.5 pl-10 pr-4 text-[14.5px]"
        />
      </div>
      {loading ? (
        <div className="ios-card h-32 animate-pulse" />
      ) : !searched ? (
        <EmptyState icon={<SearchIcon className="h-6 w-6" />} title="Search everything" description="Type a phrase to search document text, chats, notes, and quizzes." />
      ) : items.length === 0 ? (
        <EmptyState icon={<SearchIcon className="h-6 w-6" />} title="No matches" description="Try a shorter or different search phrase." />
      ) : (
        <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
          {items.map((item, idx) => (
            <Link key={`${item.kind}-${item.id}-${idx}`} href={hrefFor(item)} className="block px-4 py-3.5 hover:bg-[var(--bg-secondary)]/55">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  {String(item.kind || "item")}
                </span>
                <p className="truncate text-[14px] font-semibold">{String(item.title || "")}</p>
              </div>
              {item.subtitle ? <p className="mt-1 text-[11.5px] text-[var(--text-tertiary)]">{String(item.subtitle)}</p> : null}
              {item.snippet ? <p className="mt-1.5 line-clamp-2 text-[12.5px] text-[var(--text-secondary)]">{String(item.snippet)}</p> : null}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

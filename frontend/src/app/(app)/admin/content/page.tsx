"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileText, Folder, Trash2 } from "lucide-react";
import { useToast } from "@/components/providers";
import {
  deleteAdminCollection,
  deleteAdminDocument,
  listAdminCollections,
  listAdminDocuments,
} from "@/lib/backend";

export default function AdminContentPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<Array<Record<string, unknown>>>([]);
  const [collections, setCollections] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([listAdminDocuments(search), listAdminCollections(search)]);
      setDocs(d.items || []);
      setCollections(c.items || []);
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
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Content Moderation</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Review and remove documents and collections across tenants.</p>
      </div>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search content..." className="ios-input w-full max-w-sm px-3.5 py-2 text-[13.5px]" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="ios-card overflow-hidden">
          <p className="border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Documents ({docs.length})</p>
          <div className="divide-y divide-[var(--separator)] max-h-[60vh] overflow-y-auto">
            {docs.map((doc) => (
              <div key={String(doc.id)} className="flex items-center gap-3 px-4 py-3">
                <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{String(doc.title || "")}</p>
                  <p className="truncate text-[11px] text-[var(--text-tertiary)]">{String((doc.owner as Record<string, unknown>)?.email || doc.owner_id || "")} · {String(doc.status || "")}</p>
                </div>
                <button
                  onClick={async () => {
                    if (!window.confirm("Delete this document?")) return;
                    try { await deleteAdminDocument(String(doc.id)); await load(); } catch (err) { toast((err as Error).message, "error"); }
                  }}
                  className="text-[var(--danger)]"
                ><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </section>
        <section className="ios-card overflow-hidden">
          <p className="border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Collections ({collections.length})</p>
          <div className="divide-y divide-[var(--separator)] max-h-[60vh] overflow-y-auto">
            {collections.map((col) => (
              <div key={String(col.id)} className="flex items-center gap-3 px-4 py-3">
                <Folder className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{String(col.name || "")}</p>
                  <p className="truncate text-[11px] text-[var(--text-tertiary)]">{String((col.owner as Record<string, unknown>)?.email || "")} · {String(col.document_count ?? 0)} docs</p>
                </div>
                <button
                  onClick={async () => {
                    if (!window.confirm("Delete this collection?")) return;
                    try { await deleteAdminCollection(String(col.id)); await load(); } catch (err) { toast((err as Error).message, "error"); }
                  }}
                  className="text-[var(--danger)]"
                ><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

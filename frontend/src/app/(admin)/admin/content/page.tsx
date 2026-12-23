"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, FolderOpen, MessageSquareText, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatDateTime } from "@/lib/format";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/admin/filter-bar";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type TabKey = "documents" | "collections" | "conversations" | "saved" | "quizzes";
type Row = Record<string, unknown>;

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "documents", label: "Documents" },
  { key: "collections", label: "Collections" },
  { key: "conversations", label: "Conversations" },
  { key: "saved", label: "Saved notes" },
  { key: "quizzes", label: "Quizzes" },
];

function ownerLabel(row: Row): string {
  const owner = row.owner as { email?: string; full_name?: string } | null | undefined;
  return owner?.email || owner?.full_name || "—";
}

export default function AdminContentPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<TabKey>("documents");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let res: { items: unknown[]; total: number };
      if (tab === "documents") {
        res = await api.admin.content.documents({
          search: search || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          limit: 100,
        });
      } else if (tab === "collections") {
        res = await api.admin.content.collections({ search: search || undefined, limit: 100 });
      } else if (tab === "conversations") {
        res = await api.admin.content.conversations({ search: search || undefined, limit: 100 });
      } else if (tab === "saved") {
        res = await api.admin.content.saved({ search: search || undefined, limit: 100 });
      } else {
        res = await api.admin.content.quizzes({ search: search || undefined, status: statusFilter !== "all" ? statusFilter : undefined, limit: 100 });
      }
      setRows(res.items as unknown as Row[]);
      setTotal(res.total);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const removeRow = async (row: Row) => {
    const id = String(row.id);
    setBusyId(id);
    try {
      if (tab === "documents") await api.admin.content.deleteDocument(id, "soft");
      else if (tab === "collections") await api.admin.content.deleteCollection(id);
      else if (tab === "conversations") await api.admin.content.deleteConversation(id);
      else if (tab === "saved") await api.admin.content.deleteSaved(id);
      else await api.admin.content.deleteQuiz(id);
      toast.success("Deleted", "The item was removed from the platform.");
      await load();
    } catch (err) {
      toast.error("Couldn't delete", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const reindex = async (row: Row) => {
    const id = String(row.id);
    setBusyId(id);
    try {
      await api.admin.content.reindexDocument(id);
      toast.success("Re-index queued");
      await load();
    } catch (err) {
      toast.error("Couldn't reindex", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div>
        <h1 className="text-large-title text-primary">Content</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Moderated access to every document, collection, conversation, saved note, and quiz.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setTab(item.key);
              setStatusFilter("all");
            }}
            className={cn(
              "press h-9 rounded-full px-4 text-[13px] font-semibold transition-colors",
              tab === item.key ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <FilterBar
        className="mt-4"
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Search ${tab.replace("_", " ")}…`}
        filters={
          tab === "documents" || tab === "quizzes"
            ? [
                {
                  key: "status",
                  label: "Status",
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: [
                    { value: "all", label: "All" },
                    { value: tab === "documents" ? "ready" : "completed", label: tab === "documents" ? "Ready" : "Completed" },
                    { value: tab === "documents" ? "failed" : "in_progress", label: tab === "documents" ? "Failed" : "In progress" },
                    { value: tab === "documents" ? "processing" : "all", label: tab === "documents" ? "Processing" : "All" },
                  ].filter((opt, idx, arr) => arr.findIndex((o) => o.value === opt.value && o.label === opt.label) === idx),
                },
              ]
            : []
        }
        actions={
          <Button size="sm" variant="outline" loading={loading} onClick={() => void load()} leftIcon={<RefreshCw className="size-3.5" />}>
            Refresh
          </Button>
        }
      />

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-4 overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={tab === "documents" ? <FileText /> : tab === "collections" ? <FolderOpen /> : tab === "conversations" ? <MessageSquareText /> : <FileText />}
            title={`No ${tab.replace("_", " ")} found`}
            description="Try a different search term or filter."
          />
        ) : (
          <div className="thin-scrollbar overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-separator bg-secondary/60 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                  <th className="px-4 py-3">{tab === "documents" ? "Document" : tab === "collections" ? "Collection" : tab === "conversations" ? "Conversation" : tab === "saved" ? "Note" : "Quiz"}</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const id = String(row.id);
                  const title = String(row.title || row.name || "Untitled");
                  return (
                    <tr key={id} className="border-b border-separator last:border-0 hover:bg-fill/30">
                      <td className="max-w-[260px] px-4 py-3">
                        <p className="truncate font-semibold text-primary">{title}</p>
                        <p className="mt-0.5 truncate text-[11.5px] text-faint">{String(row.original_name || row.slug || id.slice(0, 8))}</p>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-muted">{ownerLabel(row)}</td>
                      <td className="px-4 py-3 text-muted">
                        {tab === "documents" ? (
                          <span>
                            {String(row.status || "—")} · {String(row.page_count ?? 0)} pages · {formatBytes(Number(row.size_bytes || 0))}
                          </span>
                        ) : tab === "collections" ? (
                          <span>{String(row.document_count ?? 0)} documents</span>
                        ) : tab === "conversations" ? (
                          <span>{String(row.message_count ?? 0)} messages</span>
                        ) : tab === "saved" ? (
                          <span>{Array.isArray(row.tags) ? (row.tags as string[]).join(", ") || "No tags" : "—"}</span>
                        ) : (
                          <span>
                            {String(row.status || "—")} · {String(row.score ?? 0)}/{String(row.total ?? 0)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-faint">
                        {formatDateTime(String(row.created_at || row.started_at || ""))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {tab === "documents" ? (
                            <Button size="sm" variant="ghost" loading={busyId === id} onClick={() => void reindex(row)}>
                              Reindex
                            </Button>
                          ) : null}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Delete"
                            loading={busyId === id}
                            onClick={() => void removeRow(row)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-3 px-1 text-[12px] text-faint">{total} total items</p>
    </div>
  );
}

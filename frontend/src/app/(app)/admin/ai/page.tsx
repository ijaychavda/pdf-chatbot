"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileText, Megaphone, MessageSquareWarning, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/providers";
import {
  createAdminAnnouncement,
  createPromptTemplate,
  deleteAdminAnnouncement,
  deletePromptTemplate,
  listAdminAnnouncements,
  listAdminFeedback,
  listAdminPlans,
  listPromptTemplates,
  testProvider,
  updateAdminFeedback,
} from "@/lib/backend";
import { cn } from "@/lib/utils";

export default function AdminAiPage() {
  const { toast } = useToast();
  const [feedback, setFeedback] = useState<Array<Record<string, unknown>>>([]);
  const [templates, setTemplates] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<Array<Record<string, unknown>>>([]);
  const [plans, setPlans] = useState<Array<Record<string, unknown>>>([]);
  const [note, setNote] = useState("");
  const [tpl, setTpl] = useState({ slug: "", title: "", category: "general", body: "" });
  const [ann, setAnn] = useState({ title: "", body: "", severity: "info" });
  const [providerResult, setProviderResult] = useState<string>("");

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      listAdminFeedback(),
      listPromptTemplates(),
      listAdminAnnouncements(),
      listAdminPlans(),
    ]);
    if (results[0].status === "fulfilled") setFeedback(results[0].value.items || []);
    if (results[1].status === "fulfilled") setTemplates(results[1].value.items || []);
    if (results[2].status === "fulfilled") setAnnouncements(results[2].value.items || []);
    if (results[3].status === "fulfilled") setPlans(results[3].value.items || []);
  }, []);

  useEffect(() => {
    void load().catch((err) => toast((err as Error).message, "error"));
  }, [load, toast]);

  const feedbackNote = async (id: string, status: string) => {
    try {
      await updateAdminFeedback(id, status, note || undefined);
      setNote("");
      await load();
      toast("Feedback updated", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">AI, Plans &amp; Announcements</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Provider health, prompt templates, feedback triage, plans, and announcements.</p>
      </div>

      <section className="ios-card flex flex-wrap items-center gap-3 p-4">
        <p className="text-[13px] font-semibold">Provider connection tests</p>
        {(["llm", "embedding", "ocr"] as const).map((kind) => (
          <button
            key={kind}
            onClick={async () => {
              try {
                const res = await testProvider(kind);
                const parts = [
                  res.message ? String(res.message) : "",
                  res.model ? `model ${String(res.model)}` : "",
                  res.native_dimension ? `${String(res.native_dimension)} dims` : "",
                  res.latency_ms !== undefined && res.latency_ms !== null ? `${String(res.latency_ms)} ms` : "",
                ].filter(Boolean);
                setProviderResult(`${kind}: ${res.ok ? "OK" : "failed"}${parts.length ? ` — ${parts.join(" · ")}` : ""}`);
                toast(`${kind} test complete`, res.ok ? "success" : "error");
              } catch (err) {
                toast((err as Error).message, "error");
              }
            }}
            className="ios-btn-secondary rounded-full px-3.5 py-1.5 text-[12px] font-semibold capitalize"
          >
            Test {kind}
          </button>
        ))}
        {providerResult ? <p className="w-full text-[12px] text-[var(--text-secondary)]">{providerResult}</p> : null}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="ios-card overflow-hidden">
          <p className="flex items-center gap-1.5 border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
            <MessageSquareWarning className="h-3.5 w-3.5" /> Feedback triage ({feedback.length})
          </p>
          <div className="max-h-[55vh] divide-y divide-[var(--separator)] overflow-y-auto">
            {feedback.map((f) => {
              const reviewStatus = String(f.review_status || "open");
              return (
              <div key={String(f.message_id)} className="space-y-2 px-4 py-3 text-[12.5px]">
                <p className="font-semibold">{String((f.user as Record<string, unknown>)?.email || "")} · {reviewStatus}</p>
                <p className="text-[var(--text-secondary)]">{String(f.content || "")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {["open", "reviewed", "resolved"].map((status) => (
                    <button key={status} onClick={() => void feedbackNote(String(f.message_id), status)} className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", reviewStatus === status ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-secondary)] text-[var(--text-secondary)]")}>
                      {status}
                    </button>
                  ))}
                </div>
              </div>
              );
            })}
            {feedback.length === 0 ? <p className="px-4 py-8 text-center text-[12.5px] text-[var(--text-tertiary)]">No feedback yet.</p> : null}
          </div>
          <div className="border-t border-[var(--separator)] p-3">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional admin note for the next update" className="ios-input w-full px-3 py-2 text-[12.5px]" />
          </div>
        </section>

        <section className="space-y-5">
          <div className="ios-card overflow-hidden">
            <p className="flex items-center gap-1.5 border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
              <FileText className="h-3.5 w-3.5" /> Prompt templates ({templates.length})
            </p>
            <div className="max-h-[30vh] divide-y divide-[var(--separator)] overflow-y-auto">
              {templates.map((t) => (
                <div key={String(t.id)} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{String(t.title || "")}</p>
                    <p className="truncate text-[11px] text-[var(--text-tertiary)]">{String(t.slug || "")} · {String(t.category || "")}</p>
                  </div>
                  <button onClick={async () => { try { await deletePromptTemplate(String(t.id)); await load(); } catch (err) { toast((err as Error).message, "error"); } }} className="text-[var(--danger)]"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createPromptTemplate(tpl);
                  setTpl({ slug: "", title: "", category: "general", body: "" });
                  await load();
                  toast("Template created", "success");
                } catch (err) {
                  toast((err as Error).message, "error");
                }
              }}
              className="space-y-2 border-t border-[var(--separator)] p-3"
            >
              <div className="flex gap-2">
                <input required value={tpl.slug} onChange={(e) => setTpl({ ...tpl, slug: e.target.value })} placeholder="slug" className="ios-input flex-1 min-w-0 px-3 py-2 text-[12.5px]" />
                <input required value={tpl.title} onChange={(e) => setTpl({ ...tpl, title: e.target.value })} placeholder="title" className="ios-input flex-1 min-w-0 px-3 py-2 text-[12.5px]" />
              </div>
              <textarea required value={tpl.body} onChange={(e) => setTpl({ ...tpl, body: e.target.value })} placeholder="Template body" rows={2} className="ios-input w-full px-3 py-2 text-[12.5px]" />
              <button type="submit" className="ios-btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px]"><Plus className="h-3.5 w-3.5" /> Add template</button>
            </form>
          </div>

          <div className="ios-card overflow-hidden">
            <p className="flex items-center gap-1.5 border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
              <Megaphone className="h-3.5 w-3.5" /> Announcements ({announcements.length})
            </p>
            <div className="max-h-[26vh] divide-y divide-[var(--separator)] overflow-y-auto">
              {announcements.map((a) => (
                <div key={String(a.id)} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{String(a.title || "")}</p>
                    <p className="truncate text-[11px] text-[var(--text-tertiary)]">{String(a.severity || "info")} · {a.is_active === false ? "inactive" : "active"}</p>
                  </div>
                  <button onClick={async () => { try { await deleteAdminAnnouncement(String(a.id)); await load(); } catch (err) { toast((err as Error).message, "error"); } }} className="text-[var(--danger)]"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createAdminAnnouncement(ann);
                  setAnn({ title: "", body: "", severity: "info" });
                  await load();
                  toast("Announcement published", "success");
                } catch (err) {
                  toast((err as Error).message, "error");
                }
              }}
              className="space-y-2 border-t border-[var(--separator)] p-3"
            >
              <div className="flex gap-2">
                <input required value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} placeholder="Title" className="ios-input flex-1 min-w-0 px-3 py-2 text-[12.5px]" />
                <select value={ann.severity} onChange={(e) => setAnn({ ...ann, severity: e.target.value })} className="rounded-full bg-[var(--bg-secondary)] px-3 py-2 text-[12px] font-semibold">
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <textarea required value={ann.body} onChange={(e) => setAnn({ ...ann, body: e.target.value })} placeholder="Message" rows={2} className="ios-input w-full px-3 py-2 text-[12.5px]" />
              <button type="submit" className="ios-btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px]"><Plus className="h-3.5 w-3.5" /> Publish</button>
            </form>
          </div>
        </section>
      </div>

      <section className="ios-card overflow-hidden">
        <p className="border-b border-[var(--separator)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Plans ({plans.length})</p>
        <div className="divide-y divide-[var(--separator)]">
          {plans.map((p) => (
            <div key={String(p.id || p.slug)} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
              <div>
                <p className="font-semibold">{String(p.name || "")}</p>
                <p className="text-[11.5px] text-[var(--text-tertiary)]">{String(p.slug || "")} · {Math.round(Number(p.storage_quota_bytes || 0) / (1024 * 1024))} MB storage · {String(p.daily_chat_limit ?? 0)} chats/day</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", p.is_active === false ? "bg-[var(--bg-secondary)] text-[var(--text-secondary)]" : "bg-[var(--success-soft)] text-[var(--success)]")}>
                {p.is_active === false ? "inactive" : "active"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

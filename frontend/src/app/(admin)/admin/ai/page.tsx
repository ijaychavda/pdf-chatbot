"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  MessageSquareWarning,
  Play,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatDateTime } from "@/lib/format";
import type {
  AdminDocumentRow,
  AdminPromptTemplateRow,
  RagPlaygroundResponse,
  SystemSettingRow,
} from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status-badge";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type TabKey = "settings" | "playground" | "feedback" | "templates" | "analytics";

const TABS: Array<{ key: TabKey; label: string; icon: typeof Settings2 }> = [
  { key: "settings", label: "Providers & RAG", icon: Settings2 },
  { key: "playground", label: "RAG playground", icon: FlaskConical },
  { key: "feedback", label: "Feedback", icon: MessageSquareWarning },
  { key: "templates", label: "Prompt templates", icon: Terminal },
  { key: "analytics", label: "Analytics", icon: Activity },
];

const CATEGORY_LABEL: Record<string, string> = {
  providers: "AI providers",
  retrieval: "Retrieval tuning",
  uploads: "Uploads & chunking",
  platform: "Platform",
  email: "Email / SMTP",
  general: "General",
};

export default function AdminAiPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<TabKey>("settings");

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div>
        <h1 className="text-large-title text-primary">AI & RAG</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Hot-reload provider secrets, tune retrieval, debug answers, review feedback, and manage global prompts.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "press inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors",
                tab === item.key ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
              )}
            >
              <Icon className="size-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        {tab === "settings" ? <SettingsPanel /> : null}
        {tab === "playground" ? <PlaygroundPanel /> : null}
        {tab === "feedback" ? <FeedbackPanel /> : null}
        {tab === "templates" ? <TemplatesPanel /> : null}
        {tab === "analytics" ? <AnalyticsPanel /> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ settings */

function SettingsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<SystemSettingRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string | boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.ai.settings();
      setItems(res.items);
      setDrafts({});
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirtyKeys = useMemo(
    () =>
      Object.keys(drafts).filter((key) => {
        const item = items.find((row) => row.key === key);
        if (!item) return false;
        if (item.is_secret) return typeof drafts[key] === "string" && drafts[key] !== "";
        return String(drafts[key]) !== String(item.value ?? "");
      }),
    [drafts, items],
  );

  const setDraft = (key: string, value: string | boolean) => setDrafts((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (dirtyKeys.length === 0) return;
    setSaving(true);
    try {
      const values: Record<string, unknown> = {};
      for (const key of dirtyKeys) {
        const item = items.find((row) => row.key === key);
        const value = drafts[key];
        if (item?.is_secret) {
          values[key] = value;
        } else if (typeof item?.value === "boolean") {
          values[key] = Boolean(value);
        } else if (typeof item?.value === "number") {
          values[key] = Number(value);
        } else {
          values[key] = value;
        }
      }
      const res = await api.admin.ai.updateSettings(values);
      setItems(res.items);
      setDrafts({});
      toast.success("Settings saved", "Runtime overrides applied without a restart.");
    } catch (err) {
      toast.error("Couldn't save settings", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const test = async (kind: "llm" | "embedding" | "ocr") => {
    setTesting(kind);
    try {
      const res = await api.admin.ai.testConnection(kind);
      if (res.ok) toast.success("Connection OK", res.message);
      else toast.error("Connection failed", res.message);
    } catch (err) {
      toast.error("Connection failed", errorMessage(err));
    } finally {
      setTesting(null);
    }
  };

  const grouped = useMemo(() => {
    const map: Record<string, SystemSettingRow[]> = {};
    for (const item of items) {
      const category = item.category || "general";
      map[category] = [...(map[category] || []), item];
    }
    return map;
  }, [items]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-32 w-full rounded-[20px]" />
        <Skeleton className="h-48 w-full rounded-[20px]" />
      </div>
    );
  }
  if (error) return <InlineError message={error} />;

  return (
    <div className="relative space-y-4 pb-20">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" loading={testing === "llm"} onClick={() => void test("llm")} leftIcon={<CheckCircle2 className="size-3.5" />}>
          Test LLM
        </Button>
        <Button size="sm" variant="outline" loading={testing === "embedding"} onClick={() => void test("embedding")} leftIcon={<CheckCircle2 className="size-3.5" />}>
          Test embeddings
        </Button>
        <Button size="sm" variant="outline" loading={testing === "ocr"} onClick={() => void test("ocr")} leftIcon={<CheckCircle2 className="size-3.5" />}>
          Test OCR
        </Button>
      </div>
      {Object.entries(grouped).map(([category, rows]) => (
        <section key={category} className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="text-[15.5px] font-semibold text-primary">{CATEGORY_LABEL[category] || category}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {rows.map((item) => {
              const draft = drafts[item.key];
              const value = draft !== undefined ? draft : item.is_secret ? "" : item.value;
              const dirty = dirtyKeys.includes(item.key);
              const inputId = `setting-${item.key}`;
              return (
                <div
                  key={item.key}
                  className={cn(
                    "rounded-[14px] border px-3.5 py-3",
                    dirty ? "border-accent/40 bg-accent-soft/40" : "border-transparent bg-fill/40",
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor={inputId} className="text-[12.5px] font-semibold text-primary">
                      {item.key}
                    </label>
                    <div className="flex items-center gap-1.5">
                      {item.is_secret ? <Badge tone="warning">secret</Badge> : null}
                      {item.source === "database" ? <Badge tone="indigo">override</Badge> : null}
                    </div>
                  </div>
                  {typeof item.value === "boolean" && !item.is_secret ? (
                    <button
                      id={inputId}
                      type="button"
                      role="switch"
                      aria-checked={Boolean(value)}
                      onClick={() => setDraft(item.key, !Boolean(value))}
                      className={cn(
                        "relative h-7 w-12 rounded-full transition-colors",
                        value ? "bg-success" : "bg-fill-strong",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform",
                          value ? "translate-x-[22px]" : "translate-x-0.5",
                        )}
                      />
                    </button>
                  ) : (
                    <input
                      id={inputId}
                      type={item.is_secret ? "password" : typeof item.value === "number" ? "number" : "text"}
                      className="input-base h-9 w-full text-[12.5px]"
                      value={String(value ?? "")}
                      placeholder={item.is_secret ? String(item.masked_value || "••••••••") : ""}
                      onChange={(event) => setDraft(item.key, event.target.value)}
                    />
                  )}
                  {item.is_secret ? (
                    <p className="mt-1 text-[11px] text-faint">Leave blank to keep the current secret. Enter a new value to replace it.</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <div className="ios-glass-strong sticky bottom-3 flex items-center justify-between gap-3 rounded-[18px] px-4 py-3">
        <p className="text-[12.5px] font-medium text-muted">
          {dirtyKeys.length > 0 ? `${dirtyKeys.length} unsaved change${dirtyKeys.length === 1 ? "" : "s"}` : "No pending changes"}
        </p>
        <Button
          loading={saving}
          disabled={dirtyKeys.length === 0}
          onClick={() => void save()}
          leftIcon={<Save className="size-4" />}
        >
          Save changes
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ playground */

function PlaygroundPanel() {
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState<AdminDocumentRow[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<RagPlaygroundResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api.admin.content.documents({ status: "ready", limit: 60 });
        setDocs(res.items);
      } catch {
        // playground can still run against the admin's own documents
      }
    })();
  }, []);

  const run = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await api.admin.ai.playground({ query: query.trim(), document_ids: selected.length ? selected : undefined }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const toggleDoc = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id].slice(0, 10)));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
        <h2 className="text-[15.5px] font-semibold text-primary">Retrieval debugger</h2>
        <p className="mt-1 text-[12.5px] text-muted">See dense, keyword, fusion, coverage, and refusal decisions for any query.</p>
        {error ? <InlineError message={error} className="mt-3" /> : null}
        <textarea
          className="input-base mt-3 min-h-[90px] w-full resize-y"
          placeholder="Ask a question to test retrieval…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <p className="mt-3 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">Scope documents (optional)</p>
        <div className="thin-scrollbar mt-1.5 max-h-[220px] space-y-1.5 overflow-y-auto pr-1">
          {docs.length === 0 ? (
            <p className="text-[12px] text-faint">No ready documents loaded.</p>
          ) : (
            docs.map((doc) => {
              const active = selected.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={cn(
                    "press flex w-full items-center justify-between gap-2 rounded-[11px] px-3 py-2 text-left text-[12.5px] transition-colors",
                    active ? "bg-accent-soft text-accent" : "bg-fill/50 text-muted hover:text-primary",
                  )}
                >
                  <span className="truncate font-medium">{doc.title}</span>
                  <span className="shrink-0 text-[11px] text-faint">{String(doc.owner?.email || "")}</span>
                </button>
              );
            })
          )}
        </div>
        <Button className="mt-3" fullWidth loading={loading} onClick={() => void run()} leftIcon={<Play className="size-4" />}>
          Run retrieval
        </Button>
      </section>

      <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
        {!result ? (
          <EmptyState icon={<FlaskConical />} title="Run a query to inspect retrieval" description="Diagnostics show every candidate chunk with dense and keyword scores." />
        ) : (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={result.refusal ? "warning" : "success"}>
                {result.refusal ? "Would refuse" : "Would answer"}
              </Badge>
              <Badge tone="gray">dense {result.best_dense.toFixed(3)}</Badge>
              <Badge tone="gray">keyword {result.best_keyword.toFixed(3)}</Badge>
              <Badge tone="gray">coverage {result.best_coverage.toFixed(2)}</Badge>
              <Badge tone={result.keyword_hit ? "success" : "gray"}>keyword hit</Badge>
            </div>
            <p className="mt-2 text-[12px] text-muted">Terms: {result.terms.join(", ") || "—"}</p>
            <div className="mt-3 space-y-2">
              {result.results.map((item, index) => (
                <div key={item.chunk_id} className="rounded-[14px] bg-fill/40 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-primary">
                      #{index + 1} · {item.document_name} · p.{item.page}
                      {item.section ? ` · ${item.section}` : ""}
                    </p>
                    <span className="text-[11.5px] font-semibold tabular text-muted">
                      score {item.score.toFixed(4)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-secondary">{item.snippet}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-faint">
                    <span>dense {item.dense_score.toFixed(3)}</span>
                    <span>keyword {item.keyword_score.toFixed(3)}</span>
                    <span>rrf {item.rrf_score.toFixed(4)}</span>
                    <span>coverage {item.coverage.toFixed(2)}</span>
                    {item.rerank_score != null ? <span>rerank {item.rerank_score.toFixed(3)}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ feedback */

function FeedbackPanel() {
  const { toast } = useToast();
  const [kind, setKind] = useState("all");
  const [items, setItems] = useState<Array<{ message_id: string; user: { email: string; full_name: string }; content: string; feedback: number | null; low_confidence: boolean; created_at: string | null; review_status: string; admin_note: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.ai.feedback({ kind, limit: 100 });
      setItems(res.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (messageId: string, status: "open" | "reviewed" | "resolved") => {
    try {
      const res = await api.admin.ai.updateFeedback(messageId, {
        status,
        admin_note: noteDrafts[messageId] ?? items.find((item) => item.message_id === messageId)?.admin_note ?? null,
      });
      setItems((prev) => prev.map((item) => (item.message_id === messageId ? { ...item, review_status: res.status, admin_note: res.admin_note } : item)));
      toast.success("Feedback updated");
    } catch (err) {
      toast.error("Couldn't update feedback", errorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {[
          { value: "all", label: "All" },
          { value: "thumbs_down", label: "Thumbs down" },
          { value: "thumbs_up", label: "Thumbs up" },
          { value: "low_confidence", label: "Low confidence" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setKind(option.value)}
            className={cn(
              "press h-8 rounded-full px-3.5 text-[12.5px] font-semibold",
              kind === option.value ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {error ? <InlineError message={error} className="mt-4" /> : null}
      <div className="mt-4 space-y-2.5">
        {loading ? (
          <Skeleton className="h-32 w-full rounded-[18px]" />
        ) : items.length === 0 ? (
          <EmptyState icon={<MessageSquareWarning />} title="No feedback matches this filter" />
        ) : (
          items.map((item) => (
            <div key={item.message_id} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={item.feedback === -1 ? "danger" : item.feedback === 1 ? "success" : "gray"}>
                    {item.feedback === -1 ? "Thumbs down" : item.feedback === 1 ? "Thumbs up" : "No vote"}
                  </Badge>
                  {item.low_confidence ? <Badge tone="warning">Low confidence</Badge> : null}
                  <Badge tone={item.review_status === "resolved" ? "success" : item.review_status === "reviewed" ? "indigo" : "gray"}>
                    {item.review_status}
                  </Badge>
                </div>
                <span className="text-[11.5px] text-faint">{formatDateTime(item.created_at)}</span>
              </div>
              <p className="mt-2 text-[12px] text-muted">{item.user.full_name} · {item.user.email}</p>
              <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-secondary">{item.content}</p>
              <textarea
                className="input-base mt-2 min-h-[60px] w-full resize-y text-[12.5px]"
                placeholder="Internal admin note…"
                value={noteDrafts[item.message_id] ?? item.admin_note ?? ""}
                onChange={(event) => setNoteDrafts((prev) => ({ ...prev, [item.message_id]: event.target.value }))}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["open", "reviewed", "resolved"] as const).map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant={item.review_status === status ? "primary" : "secondary"}
                    onClick={() => void update(item.message_id, status)}
                  >
                    {status}
                  </Button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ templates */

function TemplatesPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<AdminPromptTemplateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("general");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.ai.promptTemplates();
      setItems(res.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!slug.trim() || !title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const res = await api.admin.ai.createPromptTemplate({ slug: slug.trim(), title: title.trim(), category, body: body.trim() });
      setItems((prev) => [...prev, res.template]);
      setOpen(false);
      setSlug("");
      setTitle("");
      setBody("");
      toast.success("Prompt template created");
    } catch (err) {
      toast.error("Couldn't create template", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (template: AdminPromptTemplateRow) => {
    try {
      const res = await api.admin.ai.updatePromptTemplate(template.id, { is_active: !template.is_active });
      setItems((prev) => prev.map((item) => (item.id === template.id ? res.template : item)));
    } catch (err) {
      toast.error("Couldn't update template", errorMessage(err));
    }
  };

  const remove = async (id: string) => {
    try {
      await api.admin.ai.deletePromptTemplate(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      toast.error("Couldn't delete template", errorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted">Global prompt templates appear in the chat slash-command menu for every user.</p>
        <Button size="sm" leftIcon={<Plus className="size-3.5" />} onClick={() => setOpen(true)}>
          New template
        </Button>
      </div>
      {error ? <InlineError message={error} className="mt-3" /> : null}
      <div className="mt-4 space-y-2.5">
        {loading ? (
          <Skeleton className="h-24 w-full rounded-[18px]" />
        ) : items.length === 0 ? (
          <EmptyState icon={<Terminal />} title="No global prompt templates" description="Create one to share a reusable instruction across the workspace." />
        ) : (
          items.map((template) => (
            <div key={template.id} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[14.5px] font-semibold text-primary">{template.title}</h3>
                    <Badge tone="gray">/{template.slug}</Badge>
                    <Badge tone="indigo">{template.category}</Badge>
                    {!template.is_active ? <Badge tone="warning">disabled</Badge> : null}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-secondary">{template.body}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="secondary" onClick={() => void toggleActive(template)}>
                    {template.is_active ? "Disable" : "Enable"}
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Delete template" onClick={() => void remove(template.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      <Sheet
        open={open}
        onClose={() => !saving && setOpen(false)}
        title="New prompt template"
        description="Slash command available to all users."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button loading={saving} onClick={() => void create()}>Create template</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">Slug</label>
              <input className="input-base w-full" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="risk-check" />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">Category</label>
              <input className="input-base w-full" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="analysis" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Title</label>
            <input className="input-base w-full" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Risk check" />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Prompt body</label>
            <textarea className="input-base min-h-[120px] w-full resize-y" value={body} onChange={(event) => setBody(event.target.value)} placeholder="List the key risks with page citations." />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ analytics */

function AnalyticsPanel() {
  const [metric, setMetric] = useState("messages");
  const [range, setRange] = useState<"7d" | "30d" | "90d">("7d");
  const [points, setPoints] = useState<Array<{ date: string; value: number }>>([]);
  const [topUsers, setTopUsers] = useState<Array<{ user: { id: string; email: string; full_name: string; role: string }; value: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [seriesRes, topRes] = await Promise.allSettled([
      api.admin.ai.timeseries(metric, range),
      api.admin.ai.topUsers(metric, range, 10),
    ]);
    if (seriesRes.status === "fulfilled") setPoints(seriesRes.value.points);
    else setError(errorMessage(seriesRes.reason));
    if (topRes.status === "fulfilled") setTopUsers(topRes.value.items);
    setLoading(false);
  }, [metric, range]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxValue = Math.max(1, ...points.map((point) => point.value));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="h-9 rounded-[11px] border border-separator bg-surface px-2.5 text-[12.5px] font-medium text-primary" value={metric} onChange={(event) => setMetric(event.target.value)}>
          <option value="messages">Messages</option>
          <option value="prompt_tokens">Prompt tokens</option>
          <option value="output_tokens">Output tokens</option>
          <option value="uploads">Uploads</option>
          <option value="ocr_pages">OCR pages</option>
          <option value="quizzes">Quizzes</option>
          <option value="avg_latency_ms">Avg latency</option>
        </select>
        {(["7d", "30d", "90d"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setRange(item)}
            className={cn(
              "press h-8 rounded-full px-3 text-[12.5px] font-semibold",
              range === item ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
            )}
          >
            {item}
          </button>
        ))}
      </div>
      {error ? <InlineError message={error} className="mt-3" /> : null}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="text-[15.5px] font-semibold text-primary">Daily usage</h2>
          {loading ? (
            <Skeleton className="mt-4 h-48 w-full" />
          ) : (
            <div className="mt-4 flex h-52 items-end gap-1.5">
              {points.map((point) => (
                <div key={point.date} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] font-semibold tabular text-muted opacity-0 group-hover:opacity-100">{point.value}</span>
                  <div
                    className="w-full rounded-t-[5px] bg-accent/80 transition-colors group-hover:bg-accent"
                    style={{ height: `${Math.max(2, (point.value / maxValue) * 100)}%` }}
                    title={`${point.date}: ${point.value}`}
                  />
                  {points.length <= 14 ? (
                    <span className="w-full truncate text-center text-[9.5px] text-faint">{point.date.slice(5)}</span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="text-[15.5px] font-semibold text-primary">Top users</h2>
          <div className="mt-3 space-y-2">
            {loading ? (
              <Skeleton className="h-40 w-full" />
            ) : topUsers.length === 0 ? (
              <p className="text-[12.5px] text-muted">No usage recorded in this range yet.</p>
            ) : (
              topUsers.map((row, index) => (
                <div key={row.user.id} className="flex items-center gap-3 rounded-[12px] bg-fill/40 px-3 py-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-bold text-muted">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-primary">{row.user.full_name}</p>
                    <p className="truncate text-[11px] text-faint">{row.user.email}</p>
                  </div>
                  <span className="shrink-0 text-[13px] font-bold tabular text-primary">{row.value}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

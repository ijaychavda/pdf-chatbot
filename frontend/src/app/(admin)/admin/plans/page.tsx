"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, Megaphone, Plus, Save, Trash2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatBytes, formatDateTime } from "@/lib/format";
import type { AnnouncementRow, FeatureFlagRow, PlanRow } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status-badge";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type TabKey = "plans" | "flags" | "announcements";

export default function AdminPlansPage() {
  const [tab, setTab] = useState<TabKey>("plans");
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div>
        <h1 className="text-large-title text-primary">Plans & Flags</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Manage plan quotas, progressive feature flags, and in-app announcements.
        </p>
      </div>
      <div className="mt-5 flex flex-wrap gap-1.5">
        {(
          [
            { key: "plans", label: "Plans", icon: Users },
            { key: "flags", label: "Feature flags", icon: Flag },
            { key: "announcements", label: "Announcements", icon: Megaphone },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "press inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold",
                tab === item.key ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
              )}
            >
              <Icon className="size-3.5" /> {item.label}
            </button>
          );
        })}
      </div>
      <div className="mt-4">
        {tab === "plans" ? <PlansPanel /> : null}
        {tab === "flags" ? <FlagsPanel /> : null}
        {tab === "announcements" ? <AnnouncementsPanel /> : null}
      </div>
    </div>
  );
}

function PlansPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ slug: "", name: "", storage_mb: 500, max_file_mb: 50, max_pages: 500, daily_chat_limit: 100, daily_quiz_limit: 20 });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems((await api.admin.plans.list()).items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setDraft({ slug: "", name: "", storage_mb: 500, max_file_mb: 50, max_pages: 500, daily_chat_limit: 100, daily_quiz_limit: 20 });
    setOpen(true);
  };
  const openEdit = (plan: PlanRow) => {
    setEditing(plan);
    setDraft({
      slug: plan.slug,
      name: plan.name,
      storage_mb: Math.round(plan.storage_quota_bytes / (1024 * 1024)),
      max_file_mb: plan.max_file_mb,
      max_pages: plan.max_pages,
      daily_chat_limit: plan.daily_chat_limit,
      daily_quiz_limit: plan.daily_quiz_limit,
    });
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        storage_quota_bytes: Math.round(draft.storage_mb * 1024 * 1024),
        max_file_mb: draft.max_file_mb,
        max_pages: draft.max_pages,
        daily_chat_limit: draft.daily_chat_limit,
        daily_quiz_limit: draft.daily_quiz_limit,
      };
      if (editing) {
        const res = await api.admin.plans.update(editing.id, payload);
        setItems((prev) => prev.map((item) => (item.id === editing.id ? res.plan : item)));
      } else {
        const res = await api.admin.plans.create({ ...payload, slug: draft.slug.trim() });
        setItems((prev) => [...prev, res.plan]);
      }
      setOpen(false);
      toast.success("Plan saved");
    } catch (err) {
      toast.error("Couldn't save plan", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (plan: PlanRow) => {
    try {
      const res = await api.admin.plans.update(plan.id, { is_active: !plan.is_active });
      setItems((prev) => prev.map((item) => (item.id === plan.id ? res.plan : item)));
    } catch (err) {
      toast.error("Couldn't update plan", errorMessage(err));
    }
  };

  const remove = async (id: string) => {
    try {
      await api.admin.plans.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      toast.error("Couldn't delete plan", errorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex justify-end">
        <Button size="sm" leftIcon={<Plus className="size-3.5" />} onClick={openNew}>New plan</Button>
      </div>
      {error ? <InlineError message={error} className="mt-3" /> : null}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-48 rounded-[20px]" />)
        ) : items.length === 0 ? (
          <EmptyState className="col-span-full" icon={<Users />} title="No plans configured" />
        ) : (
          items.map((plan) => (
            <div key={plan.id} className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-primary">{plan.name}</h2>
                  <p className="text-[12px] text-faint">{plan.slug}</p>
                </div>
                <Badge tone={plan.is_active ? "success" : "gray"}>{plan.is_active ? "Active" : "Inactive"}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                <div><dt className="text-faint">Storage</dt><dd className="font-semibold text-primary">{formatBytes(plan.storage_quota_bytes)}</dd></div>
                <div><dt className="text-faint">Max file</dt><dd className="font-semibold text-primary">{plan.max_file_mb} MB</dd></div>
                <div><dt className="text-faint">Pages</dt><dd className="font-semibold text-primary">{plan.max_pages}</dd></div>
                <div><dt className="text-faint">Chats/day</dt><dd className="font-semibold text-primary">{plan.daily_chat_limit}</dd></div>
                <div><dt className="text-faint">Quizzes/day</dt><dd className="font-semibold text-primary">{plan.daily_quiz_limit}</dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => openEdit(plan)}>Edit</Button>
                <Button size="sm" variant="secondary" onClick={() => void toggle(plan)}>{plan.is_active ? "Disable" : "Enable"}</Button>
                <Button size="icon-sm" variant="ghost" aria-label="Delete plan" onClick={() => void remove(plan.id)}><Trash2 className="size-4" /></Button>
              </div>
            </div>
          ))
        )}
      </div>
      <Sheet
        open={open}
        onClose={() => !saving && setOpen(false)}
        title={editing ? "Edit plan" : "New plan"}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button loading={saving} onClick={() => void save()} leftIcon={<Save className="size-4" />}>Save plan</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!editing ? (
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">Slug</label>
              <input className="input-base w-full" value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} placeholder="team" />
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Name</label>
            <input className="input-base w-full" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </div>
          {(
            [
              { key: "storage_mb", label: "Storage (MB)" },
              { key: "max_file_mb", label: "Max upload (MB)" },
              { key: "max_pages", label: "Max pages" },
              { key: "daily_chat_limit", label: "Daily chats" },
              { key: "daily_quiz_limit", label: "Daily quizzes" },
            ] as const
          ).map((field) => (
            <div key={field.key}>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">{field.label}</label>
              <input
                type="number"
                min={0}
                className="input-base w-full"
                value={draft[field.key]}
                onChange={(event) => setDraft({ ...draft, [field.key]: Number(event.target.value) || 0 })}
              />
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function FlagsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<FeatureFlagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ key: "", name: "", description: "", rollout_pct: 100 });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems((await api.admin.featureFlags.list()).items);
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
    setSaving(true);
    try {
      const res = await api.admin.featureFlags.create({
        key: draft.key.trim(),
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        enabled: false,
        rollout_pct: draft.rollout_pct,
      });
      setItems((prev) => [...prev, res.flag]);
      setOpen(false);
      setDraft({ key: "", name: "", description: "", rollout_pct: 100 });
    } catch (err) {
      toast.error("Couldn't create flag", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const update = async (key: string, payload: Parameters<typeof api.admin.featureFlags.update>[1]) => {
    try {
      const res = await api.admin.featureFlags.update(key, payload);
      setItems((prev) => prev.map((item) => (item.key === key ? res.flag : item)));
    } catch (err) {
      toast.error("Couldn't update flag", errorMessage(err));
    }
  };

  const remove = async (key: string) => {
    try {
      await api.admin.featureFlags.remove(key);
      setItems((prev) => prev.filter((item) => item.key !== key));
    } catch (err) {
      toast.error("Couldn't delete flag", errorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-muted">Flags gate features such as <code className="rounded bg-fill px-1.5 py-0.5 text-[12px]">document_compare</code>.</p>
        <Button size="sm" leftIcon={<Plus className="size-3.5" />} onClick={() => setOpen(true)}>New flag</Button>
      </div>
      {error ? <InlineError message={error} className="mt-3" /> : null}
      <div className="mt-3 space-y-2.5">
        {loading ? (
          <Skeleton className="h-24 rounded-[18px]" />
        ) : items.length === 0 ? (
          <EmptyState icon={<Flag />} title="No feature flags" description="Create a flag to roll out features progressively." />
        ) : (
          items.map((flag) => (
            <div key={flag.key} className="flex flex-col justify-between gap-3 rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14.5px] font-semibold text-primary">{flag.name}</h3>
                  <Badge tone="gray">{flag.key}</Badge>
                  <Badge tone={flag.enabled ? "success" : "gray"}>{flag.enabled ? "Enabled" : "Disabled"}</Badge>
                  <Badge tone="indigo">{flag.rollout_pct}% rollout</Badge>
                </div>
                {flag.description ? <p className="mt-1 text-[12.5px] text-muted">{flag.description}</p> : null}
                {flag.allowed_roles.length > 0 ? (
                  <p className="mt-1 text-[11.5px] text-faint">Roles: {flag.allowed_roles.join(", ")}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="h-8 w-20 rounded-[10px] border border-separator bg-secondary px-2 text-[12.5px] text-primary"
                  value={flag.rollout_pct}
                  onChange={(event) => void update(flag.key, { rollout_pct: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })}
                  aria-label="Rollout percent"
                />
                <Button size="sm" variant={flag.enabled ? "secondary" : "primary"} onClick={() => void update(flag.key, { enabled: !flag.enabled })}>
                  {flag.enabled ? "Disable" : "Enable"}
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Delete flag" onClick={() => void remove(flag.key)}><Trash2 className="size-4" /></Button>
              </div>
            </div>
          ))
        )}
      </div>
      <Sheet
        open={open}
        onClose={() => !saving && setOpen(false)}
        title="New feature flag"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button loading={saving} onClick={() => void create()}>Create flag</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Key</label>
            <input className="input-base w-full" value={draft.key} onChange={(event) => setDraft({ ...draft, key: event.target.value })} placeholder="document_compare" />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Name</label>
            <input className="input-base w-full" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Document compare" />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Description</label>
            <textarea className="input-base min-h-[70px] w-full resize-y" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Rollout %</label>
            <input type="number" min={0} max={100} className="input-base w-full" value={draft.rollout_pct} onChange={(event) => setDraft({ ...draft, rollout_pct: Number(event.target.value) || 0 })} />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function AnnouncementsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ title: "", body: "", severity: "info" as "info" | "warning" | "critical" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems((await api.admin.announcements.list()).items);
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
    setSaving(true);
    try {
      const res = await api.admin.announcements.create({ title: draft.title.trim(), body: draft.body.trim(), severity: draft.severity });
      setItems((prev) => [res.announcement, ...prev]);
      setOpen(false);
      setDraft({ title: "", body: "", severity: "info" });
    } catch (err) {
      toast.error("Couldn't create announcement", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (item: AnnouncementRow) => {
    try {
      const res = await api.admin.announcements.update(item.id, { is_active: !item.is_active });
      setItems((prev) => prev.map((row) => (row.id === item.id ? res.announcement : row)));
    } catch (err) {
      toast.error("Couldn't update announcement", errorMessage(err));
    }
  };

  const remove = async (id: string) => {
    try {
      await api.admin.announcements.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      toast.error("Couldn't delete announcement", errorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex justify-end">
        <Button size="sm" leftIcon={<Plus className="size-3.5" />} onClick={() => setOpen(true)}>New announcement</Button>
      </div>
      {error ? <InlineError message={error} className="mt-3" /> : null}
      <div className="mt-3 space-y-2.5">
        {loading ? (
          <Skeleton className="h-24 rounded-[18px]" />
        ) : items.length === 0 ? (
          <EmptyState icon={<Megaphone />} title="No announcements" description="Announcements appear as a banner in every user's workspace." />
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[14.5px] font-semibold text-primary">{item.title}</h3>
                    <Badge tone={item.severity === "critical" ? "danger" : item.severity === "warning" ? "warning" : "accent"}>{item.severity}</Badge>
                    <Badge tone={item.is_active ? "success" : "gray"}>{item.is_active ? "Active" : "Hidden"}</Badge>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-secondary">{item.body}</p>
                  <p className="mt-1 text-[11px] text-faint">Created {formatDateTime(item.created_at)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="secondary" onClick={() => void toggle(item)}>{item.is_active ? "Hide" : "Show"}</Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Delete announcement" onClick={() => void remove(item.id)}><Trash2 className="size-4" /></Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      <Sheet
        open={open}
        onClose={() => !saving && setOpen(false)}
        title="New announcement"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button loading={saving} onClick={() => void create()}>Publish</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Title</label>
            <input className="input-base w-full" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-muted">Body</label>
            <textarea className="input-base min-h-[120px] w-full resize-y" value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
          </div>
          <div className="flex gap-2">
            {(["info", "warning", "critical"] as const).map((severity) => (
              <button
                key={severity}
                type="button"
                onClick={() => setDraft({ ...draft, severity })}
                className={cn(
                  "press rounded-full px-3 py-1.5 text-[12.5px] font-semibold capitalize",
                  draft.severity === severity ? "bg-accent text-on-accent" : "bg-fill text-muted",
                )}
              >
                {severity}
              </button>
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  );
}

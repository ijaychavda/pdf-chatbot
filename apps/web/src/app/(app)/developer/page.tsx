"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Send, ShieldAlert, Trash2, Webhook } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatRelative } from "@/lib/format";
import type { ApiKeyOut, WebhookOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

const ALL_SCOPES = ["read", "write", "documents", "chat", "quiz"];

export default function DeveloperPage() {
  const { toast } = useToast();
  const [keys, setKeys] = useState<ApiKeyOut[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookOut[]>([]);
  const [events, setEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [keyName, setKeyName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [creatingKey, setCreatingKey] = useState(false);
  const [issuedKey, setIssuedKey] = useState<string | null>(null);

  const [hookUrl, setHookUrl] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>([]);
  const [creatingHook, setCreatingHook] = useState(false);
  const [hookSecret, setHookSecret] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [keysRes, hooksRes] = await Promise.allSettled([api.developer.apiKeys(), api.developer.webhooks()]);
    if (keysRes.status === "fulfilled") setKeys(keysRes.value.items);
    else setError(errorMessage(keysRes.reason));
    if (hooksRes.status === "fulfilled") {
      setWebhooks(hooksRes.value.items);
      setEvents(hooksRes.value.available_events);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createKey = async () => {
    if (!keyName.trim()) {
      setFormError("Give the API key a name.");
      return;
    }
    setCreatingKey(true);
    setFormError(null);
    try {
      const res = await api.developer.createApiKey({ name: keyName.trim(), scopes });
      setKeys((prev) => [res.api_key, ...prev]);
      setIssuedKey(res.key);
      setKeyName("");
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setCreatingKey(false);
    }
  };

  const revokeKey = async (id: string) => {
    try {
      await api.developer.revokeApiKey(id);
      setKeys((prev) => prev.map((key) => (key.id === id ? { ...key, active: false, revoked_at: new Date().toISOString() } : key)));
    } catch (err) {
      toast.error("Couldn't revoke key", errorMessage(err));
    }
  };

  const createHook = async () => {
    if (!hookUrl.trim()) {
      setFormError("Enter a public HTTPS webhook URL.");
      return;
    }
    setCreatingHook(true);
    setFormError(null);
    try {
      const res = await api.developer.createWebhook({ url: hookUrl.trim(), events: hookEvents });
      setWebhooks((prev) => [res.webhook, ...prev]);
      setHookSecret(res.secret);
      setHookUrl("");
      setHookEvents([]);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setCreatingHook(false);
    }
  };

  const toggleHookEvent = (event: string) => {
    setHookEvents((prev) => (prev.includes(event) ? prev.filter((item) => item !== event) : [...prev, event]));
  };

  const deleteHook = async (id: string) => {
    try {
      await api.developer.deleteWebhook(id);
      setWebhooks((prev) => prev.filter((hook) => hook.id !== id));
    } catch (err) {
      toast.error("Couldn't delete webhook", errorMessage(err));
    }
  };

  const testHook = async (id: string) => {
    try {
      const res = await api.developer.testWebhook(id);
      if (res.delivery.success) toast.success("Test delivered", `HTTP ${res.delivery.status_code}`);
      else toast.error("Delivery failed", res.delivery.response_excerpt || "No response");
    } catch (err) {
      toast.error("Test failed", errorMessage(err));
    }
  };

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent">
          <KeyRound className="size-3.5" /> Developer
        </div>
        <h1 className="text-large-title text-primary">Developer tools</h1>
        <p className="mt-1 max-w-[640px] text-[13.5px] text-muted">
          Create scoped API keys for scripts and configure signed webhooks for document, chat, and quiz events.
        </p>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}
      {formError ? <InlineError message={formError} className="mt-4" /> : null}

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-primary">
            <KeyRound className="size-4" /> API keys
          </h2>
          <p className="mt-1 text-[12.5px] text-muted">
            Send <code className="rounded bg-fill px-1 py-0.5 text-[11.5px]">Authorization: Bearer &lt;key&gt;</code> with API requests.
          </p>

          {issuedKey ? (
            <div className="mt-3 rounded-[14px] border border-success/30 bg-success-soft p-3">
              <p className="text-[12px] font-semibold text-success">Key created — copy it now, it won&apos;t be shown again</p>
              <div className="mt-1.5 flex items-center gap-2 rounded-[10px] bg-surface px-2.5 py-2">
                <code className="min-w-0 flex-1 truncate text-[12px] text-primary">{issuedKey}</code>
                <button
                  type="button"
                  className="press text-accent"
                  aria-label="Copy API key"
                  onClick={() => {
                    void navigator.clipboard?.writeText(issuedKey);
                    toast.success("API key copied");
                  }}
                >
                  <Copy className="size-4" />
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            <input
              className="input-base w-full"
              placeholder="Key name (e.g. CI pipeline)"
              value={keyName}
              onChange={(event) => setKeyName(event.target.value)}
              maxLength={120}
            />
            <div className="flex flex-wrap gap-1.5">
              {ALL_SCOPES.map((scope) => {
                const active = scopes.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() =>
                      setScopes((prev) => (prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]))
                    }
                    className={cn(
                      "press rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                      active ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
                    )}
                  >
                    {scope}
                  </button>
                );
              })}
            </div>
            <Button size="sm" loading={creatingKey} onClick={() => void createKey()} leftIcon={<Plus className="size-3.5" />}>
              Create API key
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : keys.length === 0 ? (
              <p className="rounded-[12px] bg-fill/50 px-3 py-3 text-[12.5px] text-muted">No API keys yet.</p>
            ) : (
              keys.map((key) => (
                <div key={key.id} className="flex items-center justify-between gap-2 rounded-[14px] bg-fill/50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-primary">{key.name}</p>
                    <p className="mt-0.5 truncate text-[11.5px] text-faint">
                      {key.prefix}… · {key.scopes.join(", ")} · {key.last_used_at ? `used ${formatRelative(key.last_used_at)}` : "never used"}
                    </p>
                  </div>
                  {key.active ? (
                    <Button size="icon-sm" variant="ghost" aria-label="Revoke API key" onClick={() => void revokeKey(key.id)}>
                      <Trash2 className="size-4" />
                    </Button>
                  ) : (
                    <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10.5px] font-semibold text-danger">Revoked</span>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-primary">
            <Webhook className="size-4" /> Webhooks
          </h2>
          <p className="mt-1 flex items-start gap-1.5 text-[12.5px] text-muted">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
            Only public HTTPS endpoints are allowed — private and local addresses are blocked to prevent SSRF.
          </p>

          {hookSecret ? (
            <div className="mt-3 rounded-[14px] border border-success/30 bg-success-soft p-3">
              <p className="text-[12px] font-semibold text-success">Signing secret — copy it now</p>
              <div className="mt-1.5 flex items-center gap-2 rounded-[10px] bg-surface px-2.5 py-2">
                <code className="min-w-0 flex-1 truncate text-[12px] text-primary">{hookSecret}</code>
                <button
                  type="button"
                  className="press text-accent"
                  aria-label="Copy webhook secret"
                  onClick={() => {
                    void navigator.clipboard?.writeText(hookSecret);
                    toast.success("Secret copied");
                  }}
                >
                  <Copy className="size-4" />
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            <input
              className="input-base w-full"
              placeholder="https://example.com/hooks/pdfchat"
              value={hookUrl}
              onChange={(event) => setHookUrl(event.target.value)}
              maxLength={1000}
            />
            <div className="flex flex-wrap gap-1.5">
              {events.map((event) => {
                const active = hookEvents.includes(event);
                return (
                  <button
                    key={event}
                    type="button"
                    onClick={() => toggleHookEvent(event)}
                    className={cn(
                      "press rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                      active ? "bg-accent text-on-accent" : "bg-fill text-muted hover:text-primary",
                    )}
                  >
                    {event}
                  </button>
                );
              })}
            </div>
            <p className="text-[11.5px] text-faint">Leave events unselected to receive all events.</p>
            <Button size="sm" loading={creatingHook} onClick={() => void createHook()} leftIcon={<Plus className="size-3.5" />}>
              Add webhook
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : webhooks.length === 0 ? (
              <p className="rounded-[12px] bg-fill/50 px-3 py-3 text-[12.5px] text-muted">No webhooks configured yet.</p>
            ) : (
              webhooks.map((hook) => (
                <div key={hook.id} className="rounded-[14px] bg-fill/50 px-3.5 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-primary">{hook.url}</p>
                      <p className="mt-0.5 text-[11.5px] text-faint">
                        {hook.events.length ? hook.events.join(", ") : "All events"} · {hook.is_active ? "Active" : "Paused"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label="Send test event" onClick={() => void testHook(hook.id)}>
                        <Send className="size-4" />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Delete webhook" onClick={() => void deleteHook(hook.id)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Trash2, Webhook } from "lucide-react";
import { useToast } from "@/components/providers";
import {
  createApiKey,
  createWebhook,
  deleteWebhook,
  listApiKeys,
  listWebhooks,
  revokeApiKey,
  testWebhook,
} from "@/lib/backend";

const WEBHOOK_EVENTS = ["document.ingested", "document.failed", "quiz.completed", "message.created", "share.created"];

export default function DeveloperPage() {
  const { toast } = useToast();
  const [keys, setKeys] = useState<Array<Record<string, unknown>>>([]);
  const [hooks, setHooks] = useState<Array<Record<string, unknown>>>([]);
  const [keyName, setKeyName] = useState("");
  const [keyScope, setKeyScope] = useState("read");
  const [newKey, setNewKey] = useState("");
  const [hookUrl, setHookUrl] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>(["document.ingested"]);
  const [newSecret, setNewSecret] = useState("");

  const load = useCallback(async () => {
    try {
      const [k, w] = await Promise.all([listApiKeys(), listWebhooks()]);
      setKeys(k.items || []);
      setHooks(w.items || []);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    try {
      const res = await createApiKey(keyName.trim(), [keyScope]);
      setNewKey(res.key);
      setKeyName("");
      await load();
      toast("API key created", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const createHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hookUrl.trim()) return;
    try {
      const res = await createWebhook(hookUrl.trim(), hookEvents);
      setNewSecret(res.secret);
      setHookUrl("");
      await load();
      toast("Webhook created", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Developer Tools</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">API keys with scopes and signed webhooks.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-[17px] font-bold"><KeyRound className="h-4 w-4 text-[var(--accent)]" /> API Keys</h2>
          <form onSubmit={createKey} className="ios-card flex flex-wrap gap-2 p-3">
            <input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Key name" className="ios-input flex-1 min-w-[140px] px-3 py-2 text-[13px]" />
            <select value={keyScope} onChange={(e) => setKeyScope(e.target.value)} className="rounded-full bg-[var(--bg-secondary)] px-3 py-2 text-[12.5px] font-semibold">
              {["read", "write", "documents", "chat", "quiz"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button type="submit" className="ios-btn-primary rounded-full px-3.5 py-2 text-[12.5px]"><Plus className="inline h-3.5 w-3.5" /></button>
          </form>
          {newKey ? <p className="break-all rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2.5 text-[12px] text-[var(--accent)]">New key (copy now): {newKey}</p> : null}
          <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
            {keys.map((key) => (
              <div key={String(key.id)} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold">{String(key.name || "")}</p>
                  <p className="truncate text-[11.5px] text-[var(--text-tertiary)]">{String(key.prefix || "")} · {((key.scopes as string[]) || []).join(", ")}</p>
                </div>
                <button onClick={async () => { try { await revokeApiKey(String(key.id)); await load(); toast("Key revoked", "info"); } catch (err) { toast((err as Error).message, "error"); } }} className="text-[var(--danger)]"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            {keys.length === 0 ? <p className="px-4 py-5 text-center text-[12.5px] text-[var(--text-tertiary)]">No API keys.</p> : null}
          </div>
        </section>
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-[17px] font-bold"><Webhook className="h-4 w-4 text-[var(--accent)]" /> Webhooks</h2>
          <form onSubmit={createHook} className="ios-card space-y-2.5 p-3">
            <input value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} placeholder="https://example.com/webhook" className="ios-input w-full px-3 py-2 text-[13px]" />
            <div className="flex flex-wrap gap-1.5">
              {WEBHOOK_EVENTS.map((evt) => {
                const active = hookEvents.includes(evt);
                return (
                  <button key={evt} type="button" onClick={() => setHookEvents((prev) => active ? prev.filter((x) => x !== evt) : [...prev, evt])} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${active ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-secondary)] text-[var(--text-secondary)]"}`}>
                    {evt}
                  </button>
                );
              })}
            </div>
            <button type="submit" className="ios-btn-primary rounded-full px-4 py-2 text-[12.5px]">Add webhook</button>
          </form>
          {newSecret ? <p className="break-all rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2.5 text-[12px] text-[var(--accent)]">Signing secret (copy now): {newSecret}</p> : null}
          <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
            {hooks.map((hook) => (
              <div key={String(hook.id)} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold">{String(hook.url || "")}</p>
                  <p className="truncate text-[11.5px] text-[var(--text-tertiary)]">{((hook.events as string[]) || []).join(", ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      try {
                        const res = await testWebhook(String(hook.id));
                        const delivery = (res.delivery as Record<string, unknown>) || {};
                        toast(delivery.success ? "Webhook delivered" : `Webhook test failed (${String(delivery.status_code || "error")})`, delivery.success ? "success" : "error");
                      } catch (err) {
                        toast((err as Error).message, "error");
                      }
                    }}
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    Test
                  </button>
                  <button onClick={async () => { try { await deleteWebhook(String(hook.id)); await load(); } catch (err) { toast((err as Error).message, "error"); } }} className="text-[var(--danger)]"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
            {hooks.length === 0 ? <p className="px-4 py-5 text-center text-[12.5px] text-[var(--text-tertiary)]">No webhooks.</p> : null}
          </div>
        </section>
      </div>
    </div>
  );
}

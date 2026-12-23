"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Link2, Layers, RefreshCw, ShieldOff, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatDateTime } from "@/lib/format";
import type { AdminDeckRow, AdminShareRow, AdminWorkspaceRow } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status-badge";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type TabKey = "shares" | "decks" | "workspaces";

export default function AdminPlatformPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<TabKey>("shares");
  const [shares, setShares] = useState<AdminShareRow[]>([]);
  const [decks, setDecks] = useState<AdminDeckRow[]>([]);
  const [workspaces, setWorkspaces] = useState<AdminWorkspaceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [sharesRes, decksRes, workspacesRes] = await Promise.allSettled([
      api.admin.platform.shares(),
      api.admin.platform.decks(),
      api.admin.platform.workspaces(),
    ]);
    if (sharesRes.status === "fulfilled") setShares(sharesRes.value.items);
    if (decksRes.status === "fulfilled") setDecks(decksRes.value.items);
    if (workspacesRes.status === "fulfilled") setWorkspaces(workspacesRes.value.items);
    if (sharesRes.status === "rejected") setError(errorMessage(sharesRes.reason));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const revokeShare = async (id: string) => {
    try {
      await api.admin.platform.revokeShare(id);
      setShares((prev) => prev.map((item) => (item.id === id ? { ...item, active: false, revoked_at: new Date().toISOString() } : item)));
      toast.success("Share revoked");
    } catch (err) {
      toast.error("Couldn't revoke share", errorMessage(err));
    }
  };

  const deleteDeck = async (id: string) => {
    try {
      await api.admin.platform.deleteDeck(id);
      setDecks((prev) => prev.filter((item) => item.id !== id));
      toast.success("Deck deleted");
    } catch (err) {
      toast.error("Couldn't delete deck", errorMessage(err));
    }
  };

  const toggleWorkspace = async (ws: AdminWorkspaceRow) => {
    try {
      const res = await api.admin.platform.updateWorkspace(ws.id, { is_suspended: !ws.is_suspended });
      setWorkspaces((prev) => prev.map((item) => (item.id === ws.id ? { ...item, is_suspended: res.workspace.is_suspended } : item)));
    } catch (err) {
      toast.error("Couldn't update workspace", errorMessage(err));
    }
  };

  const deleteWorkspace = async (id: string) => {
    try {
      await api.admin.platform.deleteWorkspace(id);
      setWorkspaces((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      toast.error("Couldn't delete workspace", errorMessage(err));
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">Platform</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Moderate public share links, flashcard decks, and team workspaces.
          </p>
        </div>
        <Button size="sm" variant="outline" loading={loading} onClick={() => void load()} leftIcon={<RefreshCw className="size-3.5" />}>
          Refresh
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {(
          [
            { key: "shares", label: "Share links", icon: Link2 },
            { key: "decks", label: "Flashcard decks", icon: Layers },
            { key: "workspaces", label: "Workspaces", icon: Building2 },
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

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-4 overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-10 w-full" />)}
          </div>
        ) : tab === "shares" ? (
          shares.length === 0 ? (
            <EmptyState icon={<Link2 />} title="No share links" />
          ) : (
            <div className="thin-scrollbar overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-separator bg-secondary/60 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Protection</th>
                    <th className="px-4 py-3">Views</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shares.map((share) => (
                    <tr key={share.id} className="border-b border-separator last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold capitalize text-primary">{share.resource_type.replace("_", " ")}</p>
                        <p className="text-[11.5px] text-faint">{formatDateTime(share.created_at)}</p>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-muted">{share.owner.email}</td>
                      <td className="px-4 py-3 text-muted">{share.has_password ? "Password" : "Open link"}</td>
                      <td className="px-4 py-3 tabular text-muted">{share.view_count}</td>
                      <td className="px-4 py-3">
                        <Badge tone={share.active ? "success" : "gray"}>{share.active ? "Active" : "Revoked"}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {share.active ? (
                          <Button size="sm" variant="danger-soft" onClick={() => void revokeShare(share.id)} leftIcon={<ShieldOff className="size-3.5" />}>
                            Revoke
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "decks" ? (
          decks.length === 0 ? (
            <EmptyState icon={<Layers />} title="No flashcard decks" />
          ) : (
            <div className="divide-y divide-separator">
              {decks.map((deck) => (
                <div key={deck.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-primary">{deck.title}</p>
                    <p className="mt-0.5 truncate text-[12px] text-faint">
                      {deck.owner.email} · {deck.card_count} cards · updated {formatDateTime(deck.updated_at)}
                    </p>
                  </div>
                  <Button size="icon-sm" variant="ghost" aria-label="Delete deck" onClick={() => void deleteDeck(deck.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )
        ) : workspaces.length === 0 ? (
          <EmptyState icon={<Building2 />} title="No workspaces" />
        ) : (
          <div className="divide-y divide-separator">
            {workspaces.map((ws) => (
              <div key={ws.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13.5px] font-semibold text-primary">{ws.name}</p>
                    <Badge tone={ws.is_suspended ? "danger" : "success"}>{ws.is_suspended ? "Suspended" : "Active"}</Badge>
                  </div>
                  <p className="mt-0.5 text-[12px] text-faint">
                    {ws.slug} · {ws.member_count} members · {ws.document_count} documents · {ws.pending_invites} pending invites
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => void toggleWorkspace(ws)}>
                    {ws.is_suspended ? "Restore" : "Suspend"}
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Delete workspace" onClick={() => void deleteWorkspace(ws.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

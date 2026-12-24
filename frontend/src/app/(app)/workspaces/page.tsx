"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FolderKanban, Plus, Trash2, UserPlus } from "lucide-react";
import { useToast } from "@/components/providers";
import { EmptyState } from "@/components/ui/primitives";
import {
  addWorkspaceMember,
  attachWorkspaceDocument,
  createWorkspace,
  createWorkspaceInvite,
  getWorkspace,
  listDocuments,
  listWorkspaces,
  normalizeDocument,
  removeWorkspace,
  removeWorkspaceMember,
} from "@/lib/backend";
import type { PdfDocument } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function WorkspacesPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [name, setName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "editor">("viewer");
  const [inviteLink, setInviteLink] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"viewer" | "editor">("viewer");
  const [docs, setDocs] = useState<PdfDocument[]>([]);
  const [attachDocId, setAttachDocId] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await listWorkspaces();
      setItems(res.items || []);
      if (!selectedId && res.items?.[0]) setSelectedId(String(res.items[0].id));
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [selectedId, toast]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      setDetail(await getWorkspace(id));
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);
  useEffect(() => {
    listDocuments().then((res) => {
      setDocs(res.documents);
      if (res.documents[0]) setAttachDocId(res.documents[0].id);
    }).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const res = await createWorkspace(name.trim());
      setName("");
      await load();
      setSelectedId(String(res.workspace.id));
      toast("Workspace created", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !inviteEmail.trim()) return;
    try {
      const res = await createWorkspaceInvite(selectedId, inviteEmail.trim(), inviteRole);
      const token = String(res.token || "");
      setInviteLink(`${window.location.origin}/signup?invite=${encodeURIComponent(token)}`);
      setInviteEmail("");
      await loadDetail(selectedId);
      toast("Invite created", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const remove = async () => {
    if (!selectedId || !window.confirm("Delete this workspace?")) return;
    try {
      await removeWorkspace(selectedId);
      setSelectedId("");
      setDetail(null);
      await load();
      toast("Workspace deleted", "info");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Team Workspaces</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Share documents and invite collaborators.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-3">
          <form onSubmit={create} className="ios-card flex gap-2 p-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New workspace name" className="ios-input flex-1 min-w-0 px-3 py-2 text-[13px]" />
            <button type="submit" className="ios-btn-primary rounded-full px-3 py-2"><Plus className="h-3.5 w-3.5" /></button>
          </form>
          <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
            {items.map((ws) => (
              <button key={String(ws.id)} onClick={() => setSelectedId(String(ws.id))} className={cn("flex w-full items-center gap-2.5 px-3.5 py-3 text-left", selectedId === String(ws.id) && "bg-[var(--accent-soft)]")}>
                <FolderKanban className="h-4 w-4 text-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold">{String(ws.name || "")}</p>
                  <p className="text-[11.5px] text-[var(--text-tertiary)]">{String(ws.member_count ?? 0)} members · {String(ws.document_count ?? 0)} docs</p>
                </div>
              </button>
            ))}
            {items.length === 0 ? <p className="px-4 py-6 text-center text-[12.5px] text-[var(--text-tertiary)]">No workspaces yet.</p> : null}
          </div>
        </aside>
        <section className="lg:col-span-8 space-y-4">
          {!detail ? (
            <EmptyState icon={<FolderKanban className="h-6 w-6" />} title="Select or create a workspace" description="Workspaces let you invite viewers and editors." />
          ) : (
            <>
              <div className="ios-card flex items-center justify-between gap-3 p-4">
                <div>
                  <h2 className="text-[18px] font-bold">{String((detail.workspace as Record<string, unknown>)?.name || "Workspace")}</h2>
                  <p className="text-[12px] text-[var(--text-tertiary)]">Role: {String((detail.workspace as Record<string, unknown>)?.role || "")}</p>
                </div>
                <button onClick={() => void remove()} className="rounded-full bg-[var(--danger-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--danger)]">
                  <Trash2 className="inline h-3.5 w-3.5" /> Delete
                </button>
              </div>
              <form onSubmit={invite} className="ios-card flex flex-wrap items-center gap-2 p-4">
                <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Invite email" className="ios-input flex-1 min-w-[180px] px-3 py-2 text-[13px]" />
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "viewer" | "editor")} className="rounded-full bg-[var(--bg-secondary)] px-3 py-2 text-[12.5px] font-semibold">
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                </select>
                <button type="submit" className="ios-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold">
                  <UserPlus className="h-3.5 w-3.5" /> Invite
                </button>
                {inviteLink ? (
                  <p className="w-full break-all rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent)]">Invite link: {inviteLink}</p>
                ) : null}
              </form>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selectedId || !memberEmail.trim()) return;
                  try {
                    await addWorkspaceMember(selectedId, memberEmail.trim(), memberRole);
                    setMemberEmail("");
                    await loadDetail(selectedId);
                    toast("Member added", "success");
                  } catch (err) {
                    toast((err as Error).message, "error");
                  }
                }}
                className="ios-card flex flex-wrap items-center gap-2 p-4"
              >
                <input type="email" required value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} placeholder="Add existing user by email" className="ios-input flex-1 min-w-[180px] px-3 py-2 text-[13px]" />
                <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as "viewer" | "editor")} className="rounded-full bg-[var(--bg-secondary)] px-3 py-2 text-[12.5px] font-semibold">
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                </select>
                <button type="submit" className="ios-btn-primary rounded-full px-4 py-2 text-[12.5px] font-semibold">Add member</button>
              </form>
              <div className="ios-card flex flex-wrap items-center gap-2 p-4">
                <select value={attachDocId} onChange={(e) => setAttachDocId(e.target.value)} className="rounded-full bg-[var(--bg-secondary)] px-3 py-2 text-[12.5px] font-semibold">
                  {docs.map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
                </select>
                <button
                  onClick={async () => {
                    if (!selectedId || !attachDocId) return;
                    try {
                      await attachWorkspaceDocument(selectedId, attachDocId);
                      await loadDetail(selectedId);
                      toast("Document attached", "success");
                    } catch (err) {
                      toast((err as Error).message, "error");
                    }
                  }}
                  className="ios-btn-secondary rounded-full px-4 py-2 text-[12.5px] font-semibold"
                >
                  Attach document
                </button>
              </div>
              <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
                <p className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">Members</p>
                {((detail.members as Array<Record<string, unknown>>) || []).map((member) => (
                  <div key={String(member.user_id)} className="flex items-center justify-between px-4 py-3 text-[13px]">
                    <div>
                      <p className="font-semibold">{String(member.full_name || "")}</p>
                      <p className="text-[11.5px] text-[var(--text-tertiary)]">{String(member.email || "")}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--bg-secondary)] px-2.5 py-0.5 text-[11px] font-semibold capitalize">{String(member.role || "")}</span>
                      {String(member.role) !== "owner" ? (
                        <button
                          onClick={async () => {
                            try {
                              await removeWorkspaceMember(selectedId, String(member.user_id));
                              await loadDetail(selectedId);
                            } catch (err) {
                              toast((err as Error).message, "error");
                            }
                          }}
                          className="text-[11.5px] font-semibold text-[var(--danger)]"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

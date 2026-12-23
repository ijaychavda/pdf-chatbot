"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Mail,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatRelative } from "@/lib/format";
import type { WorkspaceDetail, WorkspaceInvite, WorkspaceOut } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

export default function WorkspacesPage() {
  const { toast } = useToast();
  const [workspaces, setWorkspaces] = useState<WorkspaceOut[]>([]);
  const [pendingInvites, setPendingInvites] = useState<WorkspaceInvite[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"editor" | "viewer">("editor");
  const [memberBusy, setMemberBusy] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("viewer");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const [acceptToken, setAcceptToken] = useState("");
  const [acceptBusy, setAcceptBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [wsRes, invitesRes] = await Promise.allSettled([api.workspaces.list(), api.workspaces.pendingInvites()]);
    if (wsRes.status === "fulfilled") {
      setWorkspaces(wsRes.value.items);
      setSelectedId((current) => current ?? wsRes.value.items[0]?.id ?? null);
    } else setError(errorMessage(wsRes.reason));
    if (invitesRes.status === "fulfilled") setPendingInvites(invitesRes.value.items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      setDetail(await api.workspaces.get(id));
    } catch (err) {
      toast.error("Couldn't load workspace", errorMessage(err));
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const createWorkspace = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await api.workspaces.create(newName.trim());
      setNewName("");
      setWorkspaces((prev) => [res.workspace, ...prev]);
      setSelectedId(res.workspace.id);
      toast.success("Workspace created");
    } catch (err) {
      toast.error("Couldn't create workspace", errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const acceptInvite = async (token: string) => {
    if (!token.trim()) return;
    setAcceptBusy(true);
    try {
      const res = await api.workspaces.acceptInvite(token.trim());
      setAcceptToken("");
      setPendingInvites((prev) => prev.filter((item) => item.id !== res.workspace.id));
      toast.success("Invite accepted", `You joined ${res.workspace.name}.`);
      await load();
      setSelectedId(res.workspace.id);
    } catch (err) {
      toast.error("Couldn't accept invite", errorMessage(err));
    } finally {
      setAcceptBusy(false);
    }
  };

  const addMember = async () => {
    if (!selectedId || !memberEmail.trim()) return;
    setMemberBusy(true);
    try {
      await api.workspaces.addMember(selectedId, { email: memberEmail.trim(), role: memberRole });
      setMemberEmail("");
      toast.success("Member added");
      await loadDetail(selectedId);
      await load();
    } catch (err) {
      toast.error("Couldn't add member", errorMessage(err));
    } finally {
      setMemberBusy(false);
    }
  };

  const createInvite = async () => {
    if (!selectedId || !inviteEmail.trim()) return;
    setInviteBusy(true);
    try {
      const res = await api.workspaces.invite(selectedId, { email: inviteEmail.trim(), role: inviteRole });
      setInviteEmail("");
      setInviteLink(`${window.location.origin}/login?invite=${encodeURIComponent(res.token)}`);
      toast.success("Invite created", "Share the link with your teammate.");
      await loadDetail(selectedId);
    } catch (err) {
      toast.error("Couldn't create invite", errorMessage(err));
    } finally {
      setInviteBusy(false);
    }
  };

  const removeMember = async (userId: string) => {
    if (!selectedId) return;
    try {
      await api.workspaces.removeMember(selectedId, userId);
      await loadDetail(selectedId);
      await load();
    } catch (err) {
      toast.error("Couldn't remove member", errorMessage(err));
    }
  };

  const updateRole = async (userId: string, role: "editor" | "viewer") => {
    if (!selectedId) return;
    try {
      await api.workspaces.updateMember(selectedId, userId, role);
      await loadDetail(selectedId);
    } catch (err) {
      toast.error("Couldn't update role", errorMessage(err));
    }
  };

  const removeWorkspace = async () => {
    if (!selectedId) return;
    try {
      await api.workspaces.remove(selectedId);
      setWorkspaces((prev) => prev.filter((ws) => ws.id !== selectedId));
      setSelectedId(null);
      setDetail(null);
    } catch (err) {
      toast.error("Couldn't delete workspace", errorMessage(err));
    }
  };

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-soft px-2.5 py-1 text-[12px] font-semibold text-indigo">
          <Building2 className="size-3.5" /> Workspaces
        </div>
        <h1 className="text-large-title text-primary">Team workspaces</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Group documents and collaborate with owner, editor, and viewer roles.
        </p>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      {pendingInvites.length > 0 ? (
        <section className="mt-5 rounded-[20px] bg-accent-soft/50 p-4 dark:border dark:border-white/[0.06]">
          <div className="mb-3 flex items-center gap-2">
            <Mail className="size-4 text-accent" />
            <h2 className="text-[14.5px] font-semibold text-primary">Pending invites for your email</h2>
          </div>
          <div className="space-y-2">
            {pendingInvites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-surface px-3.5 py-2.5">
                <div>
                  <p className="text-[13.5px] font-semibold text-primary">{invite.workspace_name || "Workspace"}</p>
                  <p className="text-[12px] text-muted">
                    Role: {invite.role} · expires {formatRelative(invite.expires_at)}
                  </p>
                </div>
              </div>
            ))}
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className="input-base flex-1"
                placeholder="Paste invite token from the link you received"
                value={acceptToken}
                onChange={(event) => setAcceptToken(event.target.value)}
              />
              <Button loading={acceptBusy} onClick={() => void acceptInvite(acceptToken)} leftIcon={<Check className="size-4" />}>
                Accept invite
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
          <h2 className="text-[15px] font-semibold text-primary">Your workspaces</h2>
          <div className="mt-3 flex gap-2">
            <input
              className="input-base min-w-0 flex-1"
              placeholder="New workspace name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void createWorkspace();
              }}
              maxLength={160}
            />
            <Button size="icon" aria-label="Create workspace" loading={creating} onClick={() => void createWorkspace()}>
              <Plus className="size-4" />
            </Button>
          </div>
          {!pendingInvites.length ? (
            <div className="mt-3 flex gap-2">
              <input
                className="input-base min-w-0 flex-1"
                placeholder="Have an invite token?"
                value={acceptToken}
                onChange={(event) => setAcceptToken(event.target.value)}
              />
              <Button size="sm" variant="secondary" loading={acceptBusy} onClick={() => void acceptInvite(acceptToken)}>
                Join
              </Button>
            </div>
          ) : null}
          {loading ? (
            <div className="mt-4 space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : workspaces.length === 0 ? (
            <EmptyState compact icon={<Building2 />} title="No workspaces yet" description="Create one to start collaborating." />
          ) : (
            <div className="mt-4 space-y-2">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => setSelectedId(ws.id)}
                  className={cn(
                    "press flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors",
                    selectedId === ws.id ? "border-accent/40 bg-accent-soft" : "border-transparent bg-fill/50 hover:bg-fill",
                  )}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-surface text-accent shadow-sm">
                    <Users className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-primary">{ws.name}</span>
                    <span className="mt-0.5 block text-[11.5px] text-faint">
                      {ws.member_count} members · {ws.document_count} docs · {ws.role}
                    </span>
                  </span>
                  {ws.is_suspended ? (
                    <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10.5px] font-semibold text-danger">Suspended</span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          {!selectedId ? (
            <EmptyState icon={<Users />} title="Select a workspace" description="Choose a workspace on the left or create a new one." />
          ) : detailLoading || !detail ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : (
            <div>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <h2 className="text-[19px] font-semibold text-primary">{detail.workspace.name}</h2>
                  <p className="mt-1 text-[12.5px] text-muted">
                    Your role: <span className="font-semibold capitalize text-primary">{detail.workspace.role}</span> ·{" "}
                    {detail.workspace.member_count} members · {detail.workspace.document_count} documents
                  </p>
                </div>
                {detail.workspace.role === "owner" ? (
                  <Button variant="danger-soft" size="sm" onClick={() => void removeWorkspace()} leftIcon={<Trash2 className="size-3.5" />}>
                    Delete
                  </Button>
                ) : null}
              </div>

              <h3 className="mt-5 text-[14px] font-semibold text-primary">Members</h3>
              <div className="mt-2 space-y-2">
                {detail.members.map((member) => (
                  <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-fill/50 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-primary">{member.full_name}</p>
                      <p className="truncate text-[12px] text-faint">{member.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {detail.workspace.role === "owner" && member.role !== "owner" ? (
                        <>
                          <select
                            className="h-8 rounded-[10px] border border-separator bg-surface px-2 text-[12.5px] font-medium text-primary"
                            value={member.role}
                            onChange={(event) => void updateRole(member.user_id, event.target.value as "editor" | "viewer")}
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <Button size="icon-sm" variant="ghost" aria-label="Remove member" onClick={() => void removeMember(member.user_id)}>
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11.5px] font-semibold capitalize text-muted">
                          <Shield className="size-3" /> {member.role}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {detail.workspace.role === "owner" ? (
                <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-[16px] bg-fill/40 p-3.5">
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-primary">
                      <UserPlus className="size-4" /> Add existing user
                    </h3>
                    <div className="mt-2 flex gap-2">
                      <input
                        className="input-base min-w-0 flex-1"
                        placeholder="user@example.com"
                        value={memberEmail}
                        onChange={(event) => setMemberEmail(event.target.value)}
                      />
                      <select
                        className="h-10 rounded-[12px] border border-separator bg-surface px-2 text-[12.5px] font-medium text-primary"
                        value={memberRole}
                        onChange={(event) => setMemberRole(event.target.value as "editor" | "viewer")}
                      >
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    </div>
                    <Button className="mt-2" size="sm" loading={memberBusy} onClick={() => void addMember()}>
                      Add member
                    </Button>
                  </div>
                  <div className="rounded-[16px] bg-fill/40 p-3.5">
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-primary">
                      <Mail className="size-4" /> Invite by email
                    </h3>
                    <div className="mt-2 flex gap-2">
                      <input
                        className="input-base min-w-0 flex-1"
                        placeholder="teammate@example.com"
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                      />
                      <select
                        className="h-10 rounded-[12px] border border-separator bg-surface px-2 text-[12.5px] font-medium text-primary"
                        value={inviteRole}
                        onChange={(event) => setInviteRole(event.target.value as "editor" | "viewer")}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                      </select>
                    </div>
                    <Button className="mt-2" size="sm" loading={inviteBusy} onClick={() => void createInvite()}>
                      Create invite link
                    </Button>
                    {inviteLink ? (
                      <div className="mt-2 flex items-center gap-2 rounded-[10px] bg-surface px-2.5 py-2">
                        <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{inviteLink}</span>
                        <button
                          type="button"
                          className="press text-accent"
                          aria-label="Copy invite link"
                          onClick={() => {
                            void navigator.clipboard?.writeText(inviteLink);
                            toast.success("Invite link copied");
                          }}
                        >
                          <Copy className="size-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {detail.invites.length > 0 ? (
                <div className="mt-5">
                  <h3 className="text-[14px] font-semibold text-primary">Pending invites</h3>
                  <div className="mt-2 space-y-1.5">
                    {detail.invites.map((invite) => (
                      <div key={invite.id} className="flex items-center justify-between gap-2 rounded-[12px] bg-fill/40 px-3 py-2 text-[12.5px]">
                        <span className="truncate text-muted">
                          {invite.email} · <span className="capitalize">{invite.role}</span>
                        </span>
                        <span className="shrink-0 text-faint">expires {formatRelative(invite.expires_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mt-5">
                <h3 className="text-[14px] font-semibold text-primary">Workspace documents</h3>
                {detail.documents.length === 0 ? (
                  <p className="mt-1.5 text-[12.5px] text-muted">
                    No documents attached yet. Attach documents from your library after creating them.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {detail.documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-2 rounded-[12px] bg-fill/40 px-3 py-2 text-[13px]">
                        <span className="truncate font-medium text-primary">{doc.title}</span>
                        <span className="shrink-0 text-[11.5px] text-faint">{doc.page_count || 0} pages</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

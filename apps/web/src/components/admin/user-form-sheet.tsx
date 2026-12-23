"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import type { AdminUserRow, PlanTier, Role } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Toggle } from "@/components/ui/toggle";
import { InlineError } from "@/components/ui/feedback";

const ROLE_OPTIONS: Array<{ value: Role; label: string }> = [
  { value: "user", label: "User" },
  { value: "moderator", label: "Moderator" },
  { value: "admin", label: "Admin" },
  { value: "super_admin", label: "Super admin" },
];

const PLAN_OPTIONS: Array<{ value: PlanTier; label: string }> = [
  { value: "free", label: "Free" },
  { value: "pro", label: "Pro" },
  { value: "enterprise", label: "Enterprise" },
];

const MB = 1024 * 1024;

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-semibold text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] leading-snug text-faint">{hint}</span> : null}
    </label>
  );
}

interface UserFormSheetProps {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  user?: AdminUserRow | null;
  actorRole?: Role;
  onSaved: () => void | Promise<void>;
}

export function UserFormSheet({ open, onClose, mode, user, actorRole, onSaved }: UserFormSheetProps) {
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("user");
  const [planTier, setPlanTier] = useState<PlanTier>("free");
  const [quotaMb, setQuotaMb] = useState("500");
  const [dailyChat, setDailyChat] = useState("");
  const [dailyQuiz, setDailyQuiz] = useState("");
  const [maxFileMb, setMaxFileMb] = useState("");
  const [emailVerified, setEmailVerified] = useState(true);
  const [forceReset, setForceReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const roleOptions = useMemo(() => {
    if (actorRole === "super_admin") return ROLE_OPTIONS;
    return ROLE_OPTIONS.filter((option) => option.value === "user" || option.value === "moderator");
  }, [actorRole]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    setTempPassword(null);
    setCopied(false);
    setPassword("");
    if (mode === "edit" && user) {
      setFullName(user.full_name);
      setEmail(user.email);
      setRole(user.role);
      setPlanTier(user.plan_tier);
      setQuotaMb(String(Math.round(user.storage_quota_bytes / MB)));
      setDailyChat(user.daily_chat_limit != null ? String(user.daily_chat_limit) : "");
      setDailyQuiz(user.daily_quiz_limit != null ? String(user.daily_quiz_limit) : "");
      setMaxFileMb(user.max_file_mb_override != null ? String(user.max_file_mb_override) : "");
      setEmailVerified(user.email_verified);
      setForceReset(user.force_password_reset);
    } else {
      setFullName("");
      setEmail("");
      setRole("user");
      setPlanTier("free");
      setQuotaMb("500");
      setDailyChat("");
      setDailyQuiz("");
      setMaxFileMb("");
      setEmailVerified(true);
      setForceReset(false);
    }
  }, [open, mode, user]);

  const parseOptionalInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.floor(value);
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (fullName.trim().length < 2) {
      setError("Please enter the user's full name.");
      return;
    }
    if (!email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    const quotaValue = Number(quotaMb);
    if (!Number.isFinite(quotaValue) || quotaValue < 0) {
      setError("Storage quota must be a non-negative number of megabytes.");
      return;
    }
    if (roleOptions.every((option) => option.value !== role)) {
      setError("You don't have permission to assign that role.");
      return;
    }
    setSaving(true);
    try {
      if (mode === "create") {
        const response = await api.admin.users.create({
          email: email.trim(),
          full_name: fullName.trim(),
          password: password.trim() ? password : undefined,
          role,
          plan_tier: planTier,
          storage_quota_bytes: Math.round(quotaValue * MB),
          daily_chat_limit: parseOptionalInt(dailyChat),
          daily_quiz_limit: parseOptionalInt(dailyQuiz),
          max_file_mb_override: parseOptionalInt(maxFileMb),
          email_verified: emailVerified,
          force_password_reset: forceReset,
        });
        await onSaved();
        if (response.temporary_password) {
          setTempPassword(response.temporary_password);
          toast.success("User created", "Share the temporary password securely.");
        } else {
          toast.success("User created");
          onClose();
        }
      } else if (user) {
        await api.admin.users.update(user.id, {
          full_name: fullName.trim(),
          email: email.trim(),
          role,
          plan_tier: planTier,
          storage_quota_bytes: Math.round(quotaValue * MB),
          daily_chat_limit: parseOptionalInt(dailyChat),
          daily_quiz_limit: parseOptionalInt(dailyQuiz),
          max_file_mb_override: parseOptionalInt(maxFileMb),
          email_verified: emailVerified,
          force_password_reset: forceReset,
        });
        await onSaved();
        toast.success("User updated");
        onClose();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copyTemp = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy", "Select and copy the password manually.");
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => !saving && onClose()}
      size="md"
      title={mode === "create" ? "Create user" : "Edit user"}
      description={
        mode === "create"
          ? "Add an account to the workspace with a role, plan, and limits."
          : user
            ? `Update profile, access, and limits for ${user.email}.`
            : undefined
      }
      footer={
        tempPassword ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} loading={saving}>
              {mode === "create" ? "Create user" : "Save changes"}
            </Button>
          </>
        )
      }
    >
      {tempPassword ? (
        <div className="space-y-4">
          <div className="rounded-[16px] bg-success-soft p-4">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-success">
              <KeyRound className="size-4" />
              Temporary password generated
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Share this once with the user. They&apos;ll be asked to reset it on next sign-in.
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-[12px] border border-separator bg-surface px-3 py-2">
              <code className="min-w-0 flex-1 select-all break-all font-mono text-[13.5px] font-semibold text-primary">
                {tempPassword}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void copyTemp()}
                leftIcon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
          <p className="text-[13px] text-muted">
            The account is active. You can manage the user from the list or detail page at any time.
          </p>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="space-y-4"
        >
          {error ? <InlineError message={error} /> : null}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Full name">
              <input
                className="input-base h-10 rounded-[11px] text-[14px]"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Alex Rivera"
                autoComplete="off"
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                className="input-base h-10 rounded-[11px] text-[14px]"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="alex@company.com"
                autoComplete="off"
              />
            </Field>
          </div>

          {mode === "create" ? (
            <Field
              label="Temporary password"
              hint="Leave blank to generate a secure temporary password automatically."
            >
              <input
                type="text"
                className="input-base h-10 rounded-[11px] text-[14px]"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Optional — e.g. BrightRiver42"
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Role">
              <select
                className="input-base h-10 rounded-[11px] text-[14px]"
                value={role}
                onChange={(event) => setRole(event.target.value as Role)}
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Plan">
              <select
                className="input-base h-10 rounded-[11px] text-[14px]"
                value={planTier}
                onChange={(event) => setPlanTier(event.target.value as PlanTier)}
              >
                {PLAN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Storage quota (MB)" hint="Applies to PDF uploads across the account.">
            <input
              type="number"
              min={0}
              className="input-base h-10 rounded-[11px] text-[14px] tabular"
              value={quotaMb}
              onChange={(event) => setQuotaMb(event.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <Field label="Daily chats" hint="Blank = plan default">
              <input
                type="number"
                min={0}
                className="input-base h-10 rounded-[11px] text-[14px] tabular"
                value={dailyChat}
                onChange={(event) => setDailyChat(event.target.value)}
              />
            </Field>
            <Field label="Daily quizzes" hint="Blank = plan default">
              <input
                type="number"
                min={0}
                className="input-base h-10 rounded-[11px] text-[14px] tabular"
                value={dailyQuiz}
                onChange={(event) => setDailyQuiz(event.target.value)}
              />
            </Field>
            <Field label="Max file (MB)" hint="Blank = default">
              <input
                type="number"
                min={1}
                className="input-base h-10 rounded-[11px] text-[14px] tabular"
                value={maxFileMb}
                onChange={(event) => setMaxFileMb(event.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1 rounded-[16px] bg-secondary/70 p-3.5">
            <div className="flex items-center justify-between gap-3 py-1.5">
              <div>
                <p className="text-[13.5px] font-semibold text-primary">Email verified</p>
                <p className="text-[12px] text-muted">Skip verification for accounts created by staff.</p>
              </div>
              <Toggle checked={emailVerified} onChange={setEmailVerified} label="Email verified" />
            </div>
            <div className="h-px bg-separator" />
            <div className="flex items-center justify-between gap-3 py-1.5">
              <div>
                <p className="text-[13.5px] font-semibold text-primary">Require password reset</p>
                <p className="text-[12px] text-muted">Prompt the user to choose a new password at next sign-in.</p>
              </div>
              <Toggle checked={forceReset} onChange={setForceReset} label="Require password reset" />
            </div>
          </div>
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
      )}
    </Sheet>
  );
}

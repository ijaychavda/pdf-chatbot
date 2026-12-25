"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth, useToast } from "@/components/providers";
import { AuthShell } from "@/components/auth/AuthShell";
import { apiFetch } from "@/lib/api";
import { normalizeUser } from "@/lib/backend";
import type { User } from "@/lib/types";

export default function SignupPage() {
  const router = useRouter();
  const { setUser, refreshUser } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState("");

  useEffect(() => {
    setInviteToken(new URLSearchParams(window.location.search).get("invite") || "");
  }, []);

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }, [password]);

  const strengthLabel = ["Too short", "Weak", "Fair", "Good", "Strong"][strength];
  const strengthColor = ["var(--text-tertiary)", "var(--danger)", "var(--warning)", "var(--accent)", "var(--success)"][strength];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const token =
        inviteToken ||
        (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("invite") : null) ||
        "";
      const res = await apiFetch<{ user: User }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          remember: true,
          ...(token ? { invite_token: token } : {}),
        }),
      });
      setUser(normalizeUser(res.user as unknown as Record<string, unknown>));
      await refreshUser();
      toast("Account created!", "success");
      router.replace(token ? "/workspaces" : "/dashboard");
    } catch (err) {
      setError((err as Error).message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell subtitle="Create your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Full name
          </label>
          <input
            type="text"
            required
            minLength={2}
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Rivera"
            className="ios-input w-full px-4 py-3 text-[15px]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Email
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="ios-input w-full px-4 py-3 text-[15px]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Password
          </label>
          <div className="relative">
            <input
              type={showPw ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="ios-input w-full px-4 py-3 pr-12 text-[15px]"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--text-tertiary)]"
              aria-label="Toggle password"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password.length > 0 && (
            <div className="mt-2.5">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className="h-1 flex-1 rounded-full transition-colors"
                    style={{
                      backgroundColor: strength >= step ? strengthColor : "var(--separator)",
                    }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-[11.5px] font-medium" style={{ color: strengthColor }}>
                {strengthLabel}
              </p>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-2xl bg-[var(--danger-soft)] px-4 py-3 text-[13px] font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="ios-btn-primary mt-2 flex w-full items-center justify-center gap-2 px-4 py-3 text-[15px]"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Create account
        </button>
      </form>

      <p className="mt-7 text-center text-[13px] text-[var(--text-secondary)]">
        Already have an account?{" "}
        <Link
          href={inviteToken ? `/login?invite=${encodeURIComponent(inviteToken)}` : "/login"}
          className="font-medium text-[var(--accent)] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

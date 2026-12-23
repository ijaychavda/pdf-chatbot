"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { CheckCircle2, LockKeyhole, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { passwordMeetsPolicy } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { AuthCard, FormError, FormField, PasswordInput, StrengthMeter } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";

function ResetForm() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!token) {
    return (
      <AuthCard>
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[18px] bg-warning-soft text-warning">
            <TriangleAlert className="size-7" strokeWidth={1.9} />
          </div>
          <h1 className="text-[23px] font-bold tracking-[-0.02em] text-primary">This reset link is incomplete</h1>
          <p className="mx-auto mt-2 max-w-[310px] text-[14px] leading-relaxed text-muted">
            The link is missing its secure token. Request a new password reset email and use the most recent link.
          </p>
          <Link
            href="/forgot-password"
            className="press mt-6 inline-flex h-11 w-full items-center justify-center rounded-[14px] bg-accent px-5 text-[14.5px] font-semibold text-on-accent hover:bg-accent-hover"
          >
            Request a new link
          </Link>
          <p className="mt-4 text-[13.5px] text-muted">
            <Link href="/login" className="font-semibold text-accent hover:underline">
              Back to sign in
            </Link>
          </p>
        </div>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard>
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[18px] bg-success-soft text-success">
            <CheckCircle2 className="size-7" strokeWidth={1.9} />
          </div>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-primary">Password updated</h1>
          <p className="mx-auto mt-2 max-w-[310px] text-[14px] leading-relaxed text-muted">
            Your password has been changed. For your security, other devices have been signed out of your account.
          </p>
          <Link
            href="/login"
            className="press mt-6 inline-flex h-11 w-full items-center justify-center rounded-[14px] bg-accent px-5 text-[14.5px] font-semibold text-on-accent hover:bg-accent-hover"
          >
            Sign in with your new password
          </Link>
        </div>
      </AuthCard>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found: { password?: string; confirm?: string } = {};
    if (!password) found.password = "Choose a new password.";
    else if (!passwordMeetsPolicy(password)) found.password = "Use at least 8 characters, including a letter and a number.";
    if (!confirm) found.confirm = "Re-enter your new password.";
    else if (confirm !== password) found.confirm = "Those passwords don't match.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFormError(null);
    try {
      await api.auth.resetPassword(token, password);
      setDone(true);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[18px] bg-accent-soft text-accent">
          <LockKeyhole className="size-7" strokeWidth={1.9} />
        </div>
        <h1 className="text-[24px] font-bold tracking-[-0.02em] text-primary">Set a new password</h1>
        <p className="mx-auto mt-2 max-w-[310px] text-[14px] leading-relaxed text-muted">
          Choose a strong password you haven&apos;t used before.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField
          label="New password"
          htmlFor="reset-password"
          error={errors.password}
          hint={!errors.password ? <StrengthMeter password={password} /> : undefined}
        >
          <PasswordInput
            id="reset-password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              if (formError) setFormError(null);
            }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            invalid={Boolean(errors.password)}
            disabled={busy}
          />
        </FormField>
        <FormField label="Confirm new password" htmlFor="reset-confirm" error={errors.confirm}>
          <PasswordInput
            id="reset-confirm"
            value={confirm}
            onChange={(value) => {
              setConfirm(value);
              if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: undefined }));
            }}
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            invalid={Boolean(errors.confirm)}
            disabled={busy}
          />
        </FormField>
        <Button type="submit" size="lg" fullWidth loading={busy}>
          {busy ? "Updating password…" : "Update password"}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-muted">
        Link expired?{" "}
        <Link href="/forgot-password" className="font-semibold text-accent hover:underline">
          Request a new one
        </Link>
      </p>
    </AuthCard>
  );
}

function ResetFallback() {
  return (
    <AuthCard>
      <div className="flex flex-col items-center">
        <Skeleton className="size-14 rounded-[18px]" />
        <Skeleton className="mt-4 h-7 w-48" />
        <Skeleton className="mt-2 h-4 w-60" />
      </div>
      <Skeleton className="mt-6 h-11 w-full rounded-[12px]" />
      <Skeleton className="mt-3 h-11 w-full rounded-[12px]" />
      <Skeleton className="mt-5 h-12 w-full rounded-[14px]" />
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetFallback />}>
      <ResetForm />
    </Suspense>
  );
}

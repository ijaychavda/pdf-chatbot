"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, KeyRound, MailCheck, Send } from "lucide-react";
import { api } from "@/lib/api";
import { isValidEmail } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { AuthCard, FormError, FormField } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";

interface SentState {
  email: string;
  message: string;
  resetToken?: string;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<SentState | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const send = async (targetEmail: string) => {
    setBusy(true);
    setFormError(null);
    try {
      const res = await api.auth.forgotPassword(targetEmail);
      setSent({ email: targetEmail, message: res.message, resetToken: res.reset_token });
      setCooldown(60);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your email address.");
      return;
    }
    if (!isValidEmail(trimmed)) {
      setError("That email address doesn't look right.");
      return;
    }
    setError(null);
    await send(trimmed);
  };

  if (sent) {
    return (
      <AuthCard>
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[18px] bg-accent-soft text-accent">
            <MailCheck className="size-7" strokeWidth={1.9} />
          </div>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-primary">Check your inbox</h1>
          <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-relaxed text-muted">
            If an account exists for <span className="font-semibold text-primary">{sent.email}</span>, we&apos;ve sent a
            link to reset your password. The link expires in 30 minutes.
          </p>
        </div>

        {sent.resetToken ? (
          <div className="mt-5 rounded-[16px] border border-accent/20 bg-accent-soft/60 p-3.5 dark:border-accent/30">
            <p className="text-[12.5px] font-semibold text-primary">Development mode — no email was sent</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              Email delivery isn&apos;t configured in this environment. Use the button below to open your one-time reset
              link directly.
            </p>
            <Link
              href={`/reset-password?token=${encodeURIComponent(sent.resetToken)}`}
              className="press mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[12px] bg-accent px-4 text-[13.5px] font-semibold text-on-accent hover:bg-accent-hover"
            >
              <KeyRound className="size-4" />
              Open reset link
            </Link>
          </div>
        ) : null}

        <div className="mt-6 space-y-2.5">
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            loading={busy}
            disabled={cooldown > 0}
            leftIcon={<Send className="size-4" />}
            onClick={() => void send(sent.email)}
          >
            {cooldown > 0 ? `Resend email in ${cooldown}s` : "Resend email"}
          </Button>
          <button
            type="button"
            onClick={() => {
              setSent(null);
              setCooldown(0);
              setFormError(null);
            }}
            className="press w-full rounded-[12px] py-2 text-[13.5px] font-semibold text-accent hover:underline"
          >
            Use a different email
          </button>
        </div>

        <p className="mt-4 text-center text-[13.5px] text-muted">
          <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">
            <ArrowLeft className="size-3.5" />
            Back to sign in
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-[18px] bg-accent-soft text-accent">
          <KeyRound className="size-7" strokeWidth={1.9} />
        </div>
        <h1 className="text-[24px] font-bold tracking-[-0.02em] text-primary">Forgot your password?</h1>
        <p className="mx-auto mt-2 max-w-[310px] text-[14px] leading-relaxed text-muted">
          Enter the email linked to your workspace and we&apos;ll send you a secure reset link.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Email" htmlFor="forgot-email" error={error}>
          <input
            id="forgot-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="input-base"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
              if (formError) setFormError(null);
            }}
            aria-invalid={error ? "true" : undefined}
            disabled={busy}
          />
        </FormField>
        <Button type="submit" size="lg" fullWidth loading={busy}>
          {busy ? "Sending link…" : "Send reset link"}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-semibold text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}

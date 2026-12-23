"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";
import {
  AuthCard,
  Checkbox,
  FormError,
  FormField,
  OAuthButtons,
  OrDivider,
  PasswordInput,
  useAuthProviders,
} from "@/components/auth/auth-ui";
import { BrandMark } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { isValidEmail, safeNextPath } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { errorMessage, firstName } from "@/lib/format";

interface FieldErrors {
  email?: string;
  password?: string;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const { login } = useAuth();
  const { toast } = useToast();
  const providers = useAuthProviders();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!isValidEmail(email)) next.email = "That email address doesn't look right.";
    if (!password) next.password = "Enter your password.";
    return next;
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFormError(null);
    try {
      const user = await login(
        email,
        password,
        remember,
        mfaRequired
          ? useRecovery
            ? { recovery_code: mfaCode.trim() }
            : { mfa_code: mfaCode.trim() }
          : undefined,
      );
      toast.success(`Welcome back, ${firstName(user.full_name)}`, "Your workspace is ready.");
      router.replace(safeNextPath(nextParam));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.message === "mfa_required") {
        setMfaRequired(true);
        setFormError(null);
        setBusy(false);
        return;
      }
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setEmail("demo@pdfchat.app");
    setPassword("Demo1234!");
    setRemember(true);
    setErrors({});
    setFormError(null);
  };

  return (
    <AuthCard>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 w-fit">
          <BrandMark className="size-14" />
        </div>
        <h1 className="text-[25px] font-bold tracking-[-0.022em] text-primary">Welcome back</h1>
        <p className="mt-1 text-[14px] text-muted">Sign in to chat with your PDFs.</p>
      </div>

      <OAuthButtons disabled={busy} />
      <OrDivider />

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Email" htmlFor="login-email" error={errors.email}>
          <input
            id="login-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="input-base"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              if (formError) setFormError(null);
            }}
            onBlur={() => {
              if (email.trim() && !isValidEmail(email)) setErrors((prev) => ({ ...prev, email: "That email address doesn't look right." }));
            }}
            aria-invalid={errors.email ? "true" : undefined}
            disabled={busy}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="login-password"
          error={errors.password}
          right={
            <Link href="/forgot-password" className="text-[12.5px] font-semibold text-accent hover:underline">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              if (formError) setFormError(null);
            }}
            autoComplete="current-password"
            invalid={Boolean(errors.password)}
            disabled={busy}
          />
        </FormField>

        {mfaRequired ? (
          <div className="rounded-[14px] border border-accent/20 bg-accent-soft/60 p-3.5 dark:border-accent/30">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-primary">
                {useRecovery ? "Enter a recovery code" : "Enter your authenticator code"}
              </p>
              <button
                type="button"
                className="press text-[12px] font-semibold text-accent hover:underline"
                onClick={() => {
                  setUseRecovery((value) => !value);
                  setMfaCode("");
                  setFormError(null);
                }}
              >
                {useRecovery ? "Use authenticator app" : "Use recovery code"}
              </button>
            </div>
            <input
              className="input-base h-11 w-full text-center text-[17px] font-semibold tracking-[0.2em]"
              value={mfaCode}
              onChange={(event) => {
                setMfaCode(useRecovery ? event.target.value : event.target.value.replace(/\D/g, "").slice(0, 6));
                if (formError) setFormError(null);
              }}
              placeholder={useRecovery ? "xxxxxx-xxxxxx" : "123456"}
              inputMode={useRecovery ? "text" : "numeric"}
              autoComplete="one-time-code"
              autoFocus
              maxLength={useRecovery ? 64 : 6}
              disabled={busy}
            />
          </div>
        ) : null}

        <Checkbox id="login-remember" checked={remember} onChange={setRemember} disabled={busy}>
          Remember this device
        </Checkbox>

        <Button type="submit" size="lg" fullWidth loading={busy} className="mt-1">
          {busy ? "Signing in…" : mfaRequired ? "Verify and sign in" : "Sign In"}
        </Button>
      </form>

      {providers.demo ? (
        <div className="mt-5 rounded-[16px] border border-accent/15 bg-accent-soft/60 px-3.5 py-3 dark:border-accent/25">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-primary">Explore the demo workspace</p>
              <p className="truncate text-[12px] text-muted tabular">demo@pdfchat.app · Demo1234!</p>
            </div>
            <Button size="sm" variant="tinted" onClick={fillDemo} disabled={busy} className="shrink-0">
              Use demo
            </Button>
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-center text-[13.5px] text-muted">
        New to PDFChat?{" "}
        <Link
          href={nextParam ? `/signup?next=${encodeURIComponent(safeNextPath(nextParam))}` : "/signup"}
          className="font-semibold text-accent hover:underline"
        >
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}

function LoginFallback() {
  return (
    <AuthCard>
      <div className="flex flex-col items-center">
        <Skeleton className="size-14 rounded-[16px]" />
        <Skeleton className="mt-4 h-7 w-44" />
        <Skeleton className="mt-2 h-4 w-56" />
      </div>
      <Skeleton className="mt-6 h-11 w-full rounded-[14px]" />
      <Skeleton className="mt-2.5 h-11 w-full rounded-[14px]" />
      <Skeleton className="mt-6 h-10 w-full" />
      <Skeleton className="mt-3 h-10 w-full" />
      <Skeleton className="mt-5 h-12 w-full rounded-[14px]" />
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

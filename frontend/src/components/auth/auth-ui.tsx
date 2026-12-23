"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { passwordStrength } from "@/lib/auth";
import { cn } from "@/lib/format";
import type { AuthProviders } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";

export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "ios-glass-strong w-full max-w-[432px] rounded-[28px] p-6 shadow-pop sm:p-8 dark:border-white/10",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  right,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string | null;
  hint?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-muted">
          {label}
        </label>
        {right}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-[12.5px] font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <div className="mt-1.5 text-[12.5px] text-faint">{hint}</div>
      ) : null}
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  placeholder = "Enter your password",
  autoComplete = "current-password",
  invalid = false,
  disabled = false,
  name,
  onBlur,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  invalid?: boolean;
  disabled?: boolean;
  name?: string;
  onBlur?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name ?? id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={invalid ? "true" : undefined}
        className="input-base pr-11"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
        className="press absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-faint transition-colors hover:bg-fill hover:text-primary"
      >
        {visible ? <EyeOff className="size-[17px]" /> : <Eye className="size-[17px]" />}
      </button>
    </div>
  );
}

export function Checkbox({
  id,
  checked,
  onChange,
  children,
  disabled = false,
  className,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex cursor-pointer select-none items-start gap-2.5 text-[13.5px] leading-snug text-muted",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden
        className={cn(
          "mt-[1px] grid size-[20px] shrink-0 place-items-center rounded-full border-[1.5px] transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface",
          checked
            ? "border-accent bg-accent text-on-accent"
            : "border-separator-strong bg-surface text-transparent hover:border-accent/70",
        )}
      >
        <Check className="size-3" strokeWidth={3.2} />
      </span>
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function OrDivider({ label = "or continue with email" }: { label?: string }) {
  return (
    <div className="my-5 flex items-center gap-3" role="separator">
      <span className="h-px flex-1 bg-separator" />
      <span className="text-[12px] font-medium text-faint">{label}</span>
      <span className="h-px flex-1 bg-separator" />
    </div>
  );
}

export function GoogleGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[18px] shrink-0", className)} aria-hidden>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.4 5.4 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
      />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z" />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function AppleGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[19px] shrink-0", className)} fill="currentColor" aria-hidden>
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.03 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.56-1.702" />
    </svg>
  );
}

const DEFAULT_PROVIDERS: AuthProviders = { google: false, apple: false, demo: true };

export function useAuthProviders(): AuthProviders {
  const [providers, setProviders] = useState<AuthProviders>(DEFAULT_PROVIDERS);
  useEffect(() => {
    let cancelled = false;
    api.auth
      .providers()
      .then((data) => {
        if (!cancelled) setProviders({ ...DEFAULT_PROVIDERS, ...data });
      })
      .catch(() => {
        // Keep defaults when the API is unreachable.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return providers;
}

/** Native-style OAuth buttons. When a provider isn't configured, explains the status clearly. */
export function OAuthButtons({ disabled = false }: { disabled?: boolean }) {
  const { toast } = useToast();
  const providers = useAuthProviders();
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);

  const start = async (provider: "google" | "apple", label: string) => {
    if (busy) return;
    setBusy(provider);
    try {
      await api.auth.oauth(provider);
      // Real OAuth would redirect here; the backend returns 501 until credentials are configured.
      toast.info(`${label} sign-in`, "Redirecting to your provider…");
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 501
          ? error.message || `${label} sign-in isn't configured on this deployment yet. Use email and password instead.`
          : error instanceof Error
            ? error.message
            : "Couldn't start sign-in. Please try again.";
      toast.info(`${label} sign-in unavailable`, message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => void start("apple", "Apple")}
        disabled={disabled || busy !== null}
        className="press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[14px] bg-[#111113] px-4 text-[14.5px] font-semibold text-white shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-colors hover:bg-black disabled:opacity-60 dark:bg-white dark:text-[#111113] dark:hover:bg-[#f2f2f7]"
      >
        {busy === "apple" ? <Loader2 className="size-[18px] animate-spin" /> : <AppleGlyph />}
        Continue with Apple
        {!providers.apple ? <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.02em] dark:bg-black/10">Demo</span> : null}
      </button>
      <button
        type="button"
        onClick={() => void start("google", "Google")}
        disabled={disabled || busy !== null}
        className="press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[14px] border border-separator bg-surface px-4 text-[14.5px] font-semibold text-primary shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-secondary disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 className="size-[18px] animate-spin" /> : <GoogleGlyph />}
        Continue with Google
        {!providers.google ? <span className="rounded-full bg-fill px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.02em] text-muted">Demo</span> : null}
      </button>
    </div>
  );
}

export function StrengthMeter({ password, showChecks = true }: { password: string; showChecks?: boolean }) {
  const strength = passwordStrength(password);
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={cn(
                "h-1.5 rounded-full transition-colors duration-200",
                step <= strength.score ? strength.barClass : "bg-fill",
              )}
            />
          ))}
        </div>
        <span className={cn("w-[92px] text-right text-[11.5px] font-semibold", strength.textClass)}>
          {password ? strength.label : "8+ characters"}
        </span>
      </div>
      {showChecks ? (
        <ul className="mt-2.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {strength.checks.map((check) => (
            <li
              key={check.label}
              className={cn(
                "flex items-center gap-1.5 text-[12px] leading-snug transition-colors",
                check.met ? "text-success" : "text-faint",
              )}
            >
              <span
                className={cn(
                  "grid size-3.5 shrink-0 place-items-center rounded-full border transition-colors",
                  check.met ? "border-success bg-success text-white" : "border-separator-strong",
                )}
              >
                {check.met ? <Check className="size-2.5" strokeWidth={3.5} /> : null}
              </span>
              {check.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Friendly banner used for rate limits, invalid credentials, and other form-level errors. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-[12px] border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium leading-snug text-danger"
    >
      <span className="mt-[3px] size-1.5 shrink-0 rounded-full bg-danger" aria-hidden />
      <span className="min-w-0 flex-1">{message}</span>
    </div>
  );
}

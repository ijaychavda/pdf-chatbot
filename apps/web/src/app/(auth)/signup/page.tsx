"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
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
  StrengthMeter,
} from "@/components/auth/auth-ui";
import { BrandMark } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { isValidEmail, passwordMeetsPolicy } from "@/lib/auth";
import { api } from "@/lib/api";
import { errorMessage, firstName } from "@/lib/format";

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  terms?: string;
}

export default function SignupPage() {
  const router = useRouter();
  const { register } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setInviteToken(params.get("invite"));
    }
    api.config
      .public()
      .then((cfg) => setClosed(!cfg.signup_open && !window.location.search.includes("invite=")))
      .catch(() => {});
  }, []);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (name.trim().length < 2) next.name = "Enter your full name.";
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!isValidEmail(email)) next.email = "That email address doesn't look right.";
    if (!password) next.password = "Choose a password.";
    else if (!passwordMeetsPolicy(password)) next.password = "Use at least 8 characters, including a letter and a number.";
    if (!terms) next.terms = "Please accept the Terms and Privacy Policy to continue.";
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
      const user = await register(name, email, password, inviteToken ? { invite_token: inviteToken } : undefined);
      toast.success(`Welcome to PDFChat, ${firstName(user.full_name)}`, "Upload your first PDF to start chatting.");
      router.replace("/dashboard");
    } catch (error) {
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <AuthCard>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 w-fit">
          <BrandMark className="size-14" />
        </div>
        <h1 className="text-[25px] font-bold tracking-[-0.022em] text-primary">Create your account</h1>
        <p className="mt-1 text-[14px] text-muted">Start chatting with your PDFs in under a minute.</p>
      </div>

      <OAuthButtons disabled={busy} />
      <OrDivider label="or sign up with email" />

      {closed ? (
        <div className="mb-4 rounded-[14px] border border-warning/25 bg-warning-soft px-3.5 py-3 text-[13px] font-medium leading-snug text-secondary">
          Registration is currently closed on this deployment. If you received an invite link, open it to continue.
        </div>
      ) : null}
      {inviteToken ? (
        <div className="mb-4 rounded-[14px] border border-success/25 bg-success-soft px-3.5 py-2.5 text-[12.5px] font-medium text-success">
          You&apos;re signing up with a workspace invite. Use the email address the invite was sent to.
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Full name" htmlFor="signup-name" error={errors.name}>
          <input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Alex Morgan"
            className="input-base"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              if (formError) setFormError(null);
            }}
            maxLength={100}
            aria-invalid={errors.name ? "true" : undefined}
            disabled={busy}
          />
        </FormField>

        <FormField label="Email" htmlFor="signup-email" error={errors.email}>
          <input
            id="signup-email"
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
            aria-invalid={errors.email ? "true" : undefined}
            disabled={busy}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="signup-password"
          error={errors.password}
          hint={!errors.password ? <StrengthMeter password={password} /> : undefined}
        >
          <PasswordInput
            id="signup-password"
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

        <div>
          <Checkbox
            id="signup-terms"
            checked={terms}
            onChange={(value) => {
              setTerms(value);
              if (errors.terms) setErrors((prev) => ({ ...prev, terms: undefined }));
            }}
            disabled={busy}
          >
            I agree to the <span className="font-semibold text-primary">Terms of Service</span> and{" "}
            <span className="font-semibold text-primary">Privacy Policy</span>, and to keep a copy of any PDFs I upload.
          </Checkbox>
          {errors.terms ? (
            <p className="mt-1.5 text-[12.5px] font-medium text-danger" role="alert">
              {errors.terms}
            </p>
          ) : null}
        </div>

        <Button type="submit" size="lg" fullWidth loading={busy} className="mt-1">
          {busy ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}

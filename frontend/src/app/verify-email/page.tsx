"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { apiFetch } from "@/lib/api";

function VerifyInner() {
  const params = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email…");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const token = params.get("token");
    if (!token) {
      setState("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    apiFetch<{ message: string }>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        setState("ok");
        setMessage(res.message || "Your email address has been verified.");
      })
      .catch((err) => {
        setState("error");
        setMessage((err as Error).message || "This verification link is invalid or has expired.");
      });
  }, [params]);

  return (
    <div className="relative flex min-h-screen items-center justify-center auth-ambient px-4">
      <ThemeToggle className="absolute right-5 top-5" />
      <div className="ios-card flex w-full max-w-[400px] flex-col items-center gap-4 rounded-[20px] p-8 text-center">
        <h1 className="text-[22px] font-bold tracking-tight">Email Verification</h1>
        {state === "loading" && <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />}
        {state === "ok" && <CheckCircle2 className="h-10 w-10 text-[var(--success)]" />}
        {state === "error" && <XCircle className="h-10 w-10 text-[var(--danger)]" />}
        <p className="text-[14px] text-[var(--text-secondary)]">{message}</p>
        <Link href="/login" className="ios-btn-primary rounded-full px-5 py-2 text-[13.5px]">
          Go to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyInner />
    </Suspense>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, CircleAlert, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { BrandLockup } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";

export default function VerifyEmailPage() {
  const [state, setState] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address…");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!token) {
      setState("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    api.auth
      .verifyEmail(token)
      .then((res) => {
        setState("success");
        setMessage(res.message);
      })
      .catch((err) => {
        setState("error");
        setMessage(errorMessage(err));
      });
  }, []);

  return (
    <div className="auth-ambient flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <BrandLockup subtitle="Email verification" />
      </div>
      <div className="w-full max-w-[440px] rounded-[24px] bg-surface p-6 text-center shadow-pop dark:border dark:border-white/10">
        {state === "loading" ? (
          <Loader2 className="mx-auto size-8 animate-spin text-accent" />
        ) : state === "success" ? (
          <span className="mx-auto grid size-14 place-items-center rounded-[18px] bg-success-soft text-success">
            <BadgeCheck className="size-7" />
          </span>
        ) : (
          <span className="mx-auto grid size-14 place-items-center rounded-[18px] bg-danger-soft text-danger">
            <CircleAlert className="size-7" />
          </span>
        )}
        <h1 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-primary">
          {state === "loading" ? "Verifying…" : state === "success" ? "Email verified" : "Verification failed"}
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/dashboard">
            <Button>Go to dashboard</Button>
          </Link>
          {state === "error" ? (
            <Link href="/settings">
              <Button variant="secondary">Request a new link</Button>
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

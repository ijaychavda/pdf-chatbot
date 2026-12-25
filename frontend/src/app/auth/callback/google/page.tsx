"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useAuth, useToast } from "@/components/providers";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { completeGoogleOAuth } from "@/lib/backend";

function CallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { refreshUser, setUser } = useAuth();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      setError("Google did not return a sign-in code. Please try again.");
      return;
    }
    let cancelled = false;
    completeGoogleOAuth(code, state)
      .then(async (user) => {
        if (cancelled) return;
        setUser(user);
        await refreshUser();
        toast("Signed in with Google", "success");
        router.replace("/dashboard");
      })
      .catch((err) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Google sign-in failed.";
        setError(message);
        toast(message, "error");
      });
    return () => {
      cancelled = true;
    };
  }, [params, refreshUser, router, setUser, toast]);

  return (
    <div className="relative flex min-h-screen items-center justify-center auth-ambient px-4">
      <ThemeToggle className="absolute right-5 top-5" />
      <div className="ios-card flex w-full max-w-sm flex-col items-center gap-4 rounded-[20px] p-8 text-center">
        {error ? (
          <>
            <p className="text-[14px] font-semibold text-[var(--danger)]">{error}</p>
            <Link href="/login" className="ios-btn-primary rounded-full px-5 py-2 text-[13.5px]">
              Back to Sign In
            </Link>
          </>
        ) : (
          <div className="flex items-center gap-2 text-[13.5px] text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            Finishing Google sign-in…
          </div>
        )}
      </div>
    </div>
  );
}

export default function GoogleCallbackPage() {
  return (
    <Suspense fallback={null}>
      <CallbackInner />
    </Suspense>
  );
}

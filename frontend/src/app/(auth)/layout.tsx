"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { safeNextPath } from "@/lib/auth";
import { BrandLockup } from "@/components/ui/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();

  // If a valid session already exists, skip the auth screens.
  useEffect(() => {
    if (loading || !user) return;
    const next = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
    router.replace(safeNextPath(next));
  }, [loading, user, router]);

  return (
    <div className="auth-ambient flex min-h-dvh flex-col">
      <div
        aria-hidden
        className="animate-float-blob pointer-events-none absolute -left-28 top-8 size-[440px] rounded-full bg-[#5AC8FA]/25 blur-3xl dark:bg-[#0A84FF]/20"
      />
      <div
        aria-hidden
        className="animate-float-blob pointer-events-none absolute -right-24 top-1/3 size-[380px] rounded-full bg-[#AF52DE]/20 blur-3xl dark:bg-[#5E5CE6]/20"
        style={{ animationDelay: "-6s" }}
      />
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
        <Link href="/" className="press rounded-[12px]" aria-label="PDFChat home">
          <BrandLockup subtitle="Chat with your PDFs" />
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle appearance"
          title="Toggle light / dark appearance"
          className="press grid size-10 place-items-center rounded-full border border-separator bg-surface/70 text-muted shadow-sm backdrop-blur transition-colors hover:text-primary"
        >
          {resolvedTheme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </button>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <footer className="relative z-10 px-4 pb-6 text-center text-[12px] leading-relaxed text-faint">
        Private by design — your PDFs and chats stay in your workspace.
      </footer>
    </div>
  );
}

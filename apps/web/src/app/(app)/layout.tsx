"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { BrandMark } from "@/components/ui/brand";

function WorkspaceLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-pulse">
          <BrandMark className="size-14" />
        </div>
        <p className="text-[13px] font-medium text-faint">Preparing your workspace…</p>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading || user) return;
    const target = pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login";
    router.replace(target);
  }, [loading, user, router, pathname]);

  if (loading || !user) return <WorkspaceLoader />;

  return (
    <AppShell>
      <main id="main-content" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </AppShell>
  );
}

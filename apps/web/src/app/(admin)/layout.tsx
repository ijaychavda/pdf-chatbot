"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { AdminShell } from "@/components/admin/admin-shell";
import { BrandMark } from "@/components/ui/brand";

const STAFF_ROLES = ["moderator", "admin", "super_admin"] as const;

function AdminLoader({ message = "Preparing the admin console…" }: { message?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-pulse">
          <BrandMark className="size-14" />
        </div>
        <p className="text-[13px] font-medium text-faint">{message}</p>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isStaff = Boolean(user && STAFF_ROLES.includes(user.role as (typeof STAFF_ROLES)[number]));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const target = pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login";
      router.replace(target);
      return;
    }
    if (!isStaff) router.replace("/dashboard");
  }, [loading, user, isStaff, router, pathname]);

  if (loading || !user || !isStaff) {
    return <AdminLoader message={loading ? "Preparing the admin console…" : "Checking permissions…"} />;
  }

  return <AdminShell>{children}</AdminShell>;
}

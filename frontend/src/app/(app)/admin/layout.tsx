"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/providers";
import { canAccessAdminPath } from "@/lib/permissions";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return null;

  if (!canAccessAdminPath(user.role || "user", pathname)) {
    return (
      <div className="mx-auto max-w-md space-y-3 px-4 py-20 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--warning)]" />
        <h1 className="text-[22px] font-semibold tracking-[-0.03em]">Admin access required</h1>
        <p className="text-[13.5px] text-[var(--text-secondary)]">
          Your role does not have access to this section of the Admin Console.
        </p>
        <Link href="/dashboard" className="ios-btn-primary inline-block rounded-full px-5 py-2 text-[13.5px]">
          Back to Home
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

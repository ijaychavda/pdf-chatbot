"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";
import { BrandMark } from "@/components/ui/brand";

export default function RootPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? "/dashboard" : "/login");
  }, [loading, user, router]);

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-pulse">
          <BrandMark className="size-14" />
        </div>
        <p className="text-[13px] font-medium text-faint">Opening your workspace…</p>
      </div>
    </div>
  );
}

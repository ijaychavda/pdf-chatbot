import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { BrandMark } from "@/components/ui/brand";

export default function NotFound() {
  return (
    <div className="auth-ambient grid min-h-dvh place-items-center px-5">
      <div className="ios-glass-strong w-full max-w-[420px] rounded-[28px] p-7 text-center shadow-pop sm:p-8">
        <div className="mx-auto mb-5 w-fit">
          <BrandMark className="size-14" />
        </div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-accent">404 · Page not found</p>
        <h1 className="mt-2 text-[24px] font-bold tracking-[-0.02em] text-primary">This page wandered off</h1>
        <p className="mx-auto mt-2 max-w-[300px] text-[14px] leading-relaxed text-muted">
          The page you&apos;re looking for doesn&apos;t exist, was moved, or belongs to a different workspace.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[14.5px] font-semibold text-on-accent shadow-[0_1px_2px_rgba(0,0,0,0.1)] hover:bg-accent-hover"
          >
            Back to dashboard
            <ArrowRight className="size-4" />
          </Link>
          <Link
            href="/library"
            className="press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-fill px-5 text-[14.5px] font-semibold text-primary hover:bg-fill-strong"
          >
            <Compass className="size-4" />
            Open library
          </Link>
        </div>
      </div>
    </div>
  );
}

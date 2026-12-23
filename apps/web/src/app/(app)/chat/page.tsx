import type { Metadata } from "next";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { NewChatLanding } from "@/components/chat/new-chat-landing";
import { BrandLockup } from "@/components/ui/brand";

export const metadata: Metadata = {
  title: "New chat",
};

function ChatLandingFallback() {
  return (
    <div className="flex h-[calc(100dvh-70px-env(safe-area-inset-bottom))] flex-col overflow-hidden bg-canvas lg:h-dvh">
      <header className="flex h-14 shrink-0 items-center border-b border-separator bg-[var(--bg-glass)] px-4 backdrop-blur-2xl">
        <BrandLockup subtitle="New chat" />
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted">
        <Loader2 className="size-6 animate-spin text-accent" />
        <p className="text-[13px] font-medium">Preparing a new chat…</p>
      </div>
    </div>
  );
}

export default function NewChatPage() {
  return (
    <Suspense fallback={<ChatLandingFallback />}>
      <NewChatLanding />
    </Suspense>
  );
}

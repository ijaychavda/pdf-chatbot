"use client";

import { useParams } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export default function ChatConversationPage() {
  const params = useParams<{ id: string | string[] }>();
  const raw = params?.id;
  const id = Array.isArray(raw) ? raw[0] : raw;

  if (!id) return null;

  // Remount the workspace whenever the route id changes so stream state never leaks across chats.
  return <ChatWorkspace key={id} conversationId={id} />;
}

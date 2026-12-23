"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  Clock,
  FilePlus2,
  FileText,
  GitCompareArrows,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  MessageSquarePlus,
  MessageSquareText,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { cn, formatRelative, pluralize } from "@/lib/format";
import type { CollectionOut, ConversationCard, DocumentOut } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { useUpload } from "@/components/providers/upload-provider";
import { CollectionGlyph } from "@/components/collections/collection-glyph";
import { Kbd } from "@/components/ui/feedback";

interface CommandPaletteContextValue {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: boolean;
}

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(null);

export function useCommandPalette(): CommandPaletteContextValue {
  const ctx = useContext(CommandPaletteContext);
  if (!ctx) throw new Error("useCommandPalette must be used inside CommandPaletteProvider");
  return ctx;
}

interface PaletteItem {
  id: string;
  group: "Actions" | "Conversations" | "Collections" | "PDFs";
  label: string;
  subtitle?: string;
  icon: ReactNode;
  hint?: string;
  keywords?: string;
  run: () => void;
}

const GROUP_ORDER: PaletteItem["group"][] = ["Actions", "Conversations", "Collections", "PDFs"];

function ActionIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon className="size-4" strokeWidth={2} />;
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const { toggleTheme, resolvedTheme } = useTheme();
  const { uploadFiles } = useUpload();

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [conversations, setConversations] = useState<ConversationCard[]>([]);
  const [collections, setCollections] = useState<CollectionOut[]>([]);
  const [documents, setDocuments] = useState<DocumentOut[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);

  const close = useCallback(() => setIsOpen(false), []);
  const open = useCallback(() => setIsOpen(true), []);
  const toggle = useCallback(() => setIsOpen((value) => !value), []);

  // Global shortcuts: Cmd/Ctrl+K (palette), Cmd/Ctrl+N (new chat).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setIsOpen((value) => !value);
      } else if (key === "n" && !event.shiftKey) {
        event.preventDefault();
        setIsOpen(false);
        router.push("/chat");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  // Load searchable data each time the palette opens (only when signed in).
  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setActiveIndex(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    if (!user) return () => window.clearTimeout(focusTimer);
    let cancelled = false;
    setLoading(true);
    Promise.allSettled([
      api.conversations.list({ limit: 40, filter: "active" }),
      api.collections.list(),
      api.documents.list({ limit: 200, sort: "newest" }),
    ]).then(([convRes, colRes, docRes]) => {
      if (cancelled) return;
      if (convRes.status === "fulfilled") setConversations(convRes.value.items);
      if (colRes.status === "fulfilled") setCollections(colRes.value.items);
      if (docRes.status === "fulfilled") setDocuments(docRes.value.items);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(focusTimer);
    };
  }, [isOpen, user]);

  const navigate = useCallback(
    (href: string) => {
      setIsOpen(false);
      router.push(href);
    },
    [router],
  );

  const triggerUpload = useCallback(() => {
    setIsOpen(false);
    window.setTimeout(() => fileInputRef.current?.click(), 60);
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    if (!user) return [];
    const actions: PaletteItem[] = [
      {
        id: "action:upload",
        group: "Actions",
        label: "Upload PDFs",
        subtitle: "Add one or more PDFs to your library",
        icon: <ActionIcon icon={Upload} />,
        keywords: "add import file documents",
        run: triggerUpload,
      },
      {
        id: "action:new-chat",
        group: "Actions",
        label: "New Chat",
        subtitle: "Ask across your PDFs with page citations",
        icon: <ActionIcon icon={MessageSquarePlus} />,
        hint: "⌘N",
        keywords: "ask start conversation",
        run: () => navigate("/chat"),
      },
      {
        id: "action:multi-chat",
        group: "Actions",
        label: "New Multi-PDF Chat",
        subtitle: "Start a chat scoped to your whole library",
        icon: <ActionIcon icon={FilePlus2} />,
        keywords: "all library conversation",
        run: () => navigate("/chat?scope=all"),
      },
      {
        id: "action:compare",
        group: "Actions",
        label: "Compare PDFs",
        subtitle: "Ask for a side-by-side comparison with citations",
        icon: <ActionIcon icon={GitCompareArrows} />,
        keywords: "contrast versus diff",
        run: () => navigate("/chat?scope=all&mode=compare"),
      },
      {
        id: "action:theme",
        group: "Actions",
        label: resolvedTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        subtitle: "Toggle appearance",
        icon: <ActionIcon icon={resolvedTheme === "dark" ? Sun : Moon} />,
        keywords: "theme dark light appearance",
        run: () => {
          toggleTheme();
          setIsOpen(false);
        },
      },
      {
        id: "nav:dashboard",
        group: "Actions",
        label: "Go to Dashboard",
        icon: <ActionIcon icon={LayoutDashboard} />,
        keywords: "home overview",
        run: () => navigate("/dashboard"),
      },
      {
        id: "nav:library",
        group: "Actions",
        label: "Go to Library",
        icon: <ActionIcon icon={Library} />,
        keywords: "pdfs documents files",
        run: () => navigate("/library"),
      },
      {
        id: "nav:quiz",
        group: "Actions",
        label: "Go to Quizzes",
        icon: <ActionIcon icon={GraduationCap} />,
        keywords: "quiz exam test practice mcq questions results",
        run: () => navigate("/quiz"),
      },
      {
        id: "quiz:create",
        group: "Actions",
        label: "Create a new quiz",
        subtitle: "Practice questions from your PDFs",
        icon: <ActionIcon icon={GraduationCap} />,
        keywords: "quiz generate exam practice test mcq true false short answer",
        run: () => navigate("/quiz/create"),
      },
      {
        id: "nav:history",
        group: "Actions",
        label: "Go to History",
        icon: <ActionIcon icon={History} />,
        keywords: "chats threads archive",
        run: () => navigate("/history"),
      },
      {
        id: "nav:saved",
        group: "Actions",
        label: "Go to Saved Answers",
        icon: <ActionIcon icon={Bookmark} />,
        keywords: "bookmarks notes notebook",
        run: () => navigate("/saved"),
      },
      {
        id: "nav:settings",
        group: "Actions",
        label: "Go to Settings",
        icon: <ActionIcon icon={Settings} />,
        keywords: "preferences account appearance",
        run: () => navigate("/settings"),
      },
    ];
    if (["moderator", "admin", "super_admin"].includes(user.role)) {
      actions.push({
        id: "nav:admin",
        group: "Actions",
        label: "Open Admin Console",
        subtitle: "Users, roles, sessions, and audit logs",
        icon: <ActionIcon icon={ShieldCheck} />,
        keywords: "admin moderation staff users audit security console",
        run: () => navigate("/admin"),
      });
    }

    const convItems: PaletteItem[] = conversations.map((conv) => ({
      id: `conv:${conv.id}`,
      group: "Conversations",
      label: conv.title,
      subtitle: `${pluralize(conv.doc_count, "PDF")} · ${formatRelative(conv.last_msg_at || conv.created_at)}`,
      icon: <ActionIcon icon={MessageSquareText} />,
      keywords: conv.last_message_preview || "",
      run: () => navigate(`/chat/${conv.id}`),
    }));

    const collectionItems: PaletteItem[] = collections.map((collection) => ({
      id: `collection:${collection.id}`,
      group: "Collections",
      label: collection.name,
      subtitle: `${pluralize(collection.document_count, "PDF")} · ${pluralize(collection.page_count, "page")}`,
      icon: <CollectionGlyph color={collection.color} icon={collection.icon} size="sm" />,
      keywords: "folder collection",
      run: () => navigate(`/collections/${collection.id}`),
    }));

    const documentItems: PaletteItem[] = documents.map((doc) => ({
      id: `doc:${doc.id}`,
      group: "PDFs",
      label: doc.title,
      subtitle: `${doc.page_count ? pluralize(doc.page_count, "page") : "Processing"} · ${doc.collection_name || doc.status}`,
      icon: <ActionIcon icon={FileText} />,
      keywords: `${doc.original_name} ${doc.tags.join(" ")}`,
      run: () => navigate(`/library?doc=${doc.id}`),
    }));

    const all = [...actions, ...convItems, ...collectionItems, ...documentItems];
    const q = query.trim().toLowerCase();
    if (!q) {
      // Default view: actions, 5 recent chats, collections, 5 recent docs.
      const defaults = [
        ...actions,
        ...convItems.slice(0, 5),
        ...collectionItems,
        ...documentItems.slice(0, 5),
      ];
      return defaults.slice(0, 24);
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return all
      .filter((item) => {
        const haystack = `${item.label} ${item.subtitle || ""} ${item.keywords || ""}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, 30);
  }, [user, conversations, collections, documents, query, resolvedTheme, navigate, toggleTheme, triggerUpload]);

  const grouped = useMemo(() => {
    const map = new Map<PaletteItem["group"], PaletteItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return GROUP_ORDER.filter((group) => (map.get(group)?.length ?? 0) > 0).map((group) => ({
      group,
      items: map.get(group)!,
    }));
  }, [items]);

  const flat = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, flat.length - 1)));
  }, [flat.length]);

  useEffect(() => {
    if (!isOpen) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-palette-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen]);

  const runItem = useCallback((item: PaletteItem | undefined) => {
    if (!item) return;
    item.run();
  }, []);

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (flat.length ? (index + 1) % flat.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (flat.length ? (index - 1 + flat.length) % flat.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      runItem(flat[activeIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  let runningIndex = -1;

  return (
    <CommandPaletteContext.Provider value={{ open, close, toggle, isOpen }}>
      {children}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = event.target.files ? Array.from(event.target.files) : [];
          if (files.length > 0) void uploadFiles(files);
          event.target.value = "";
        }}
      />
      {mounted
        ? createPortal(
            <AnimatePresence>
              {isOpen ? (
                <div className="fixed inset-0 z-[125] flex items-start justify-center px-3 pt-[9vh] sm:px-4 sm:pt-[12vh]">
                  <motion.div
                    className="absolute inset-0 bg-black/35 backdrop-blur-[3px]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => setIsOpen(false)}
                    aria-hidden
                  />
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Command palette"
                    initial={{ opacity: 0, y: -14, scale: 0.975 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.98 }}
                    transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.8 }}
                    className="relative z-10 flex max-h-[74dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-[22px] bg-surface shadow-pop dark:border dark:border-white/10"
                  >
                    <div className="flex items-center gap-3 border-b border-separator px-4 py-3">
                      <Search className="size-[18px] shrink-0 text-faint" />
                      <input
                        ref={inputRef}
                        value={query}
                        onChange={(event) => {
                          setQuery(event.target.value);
                          setActiveIndex(0);
                        }}
                        onKeyDown={onInputKeyDown}
                        placeholder="Search PDFs, collections, chats, or type a command…"
                        className="min-w-0 flex-1 bg-transparent text-[15.5px] leading-6 text-primary outline-none placeholder:text-faint"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="Search commands, PDFs, chats, and collections"
                      />
                      {query ? (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => {
                            setQuery("");
                            inputRef.current?.focus();
                          }}
                          className="press grid size-7 place-items-center rounded-full text-faint hover:bg-fill hover:text-primary"
                        >
                          <X className="size-4" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="press hidden sm:inline-flex"
                        aria-label="Close command palette"
                      >
                        <Kbd>Esc</Kbd>
                      </button>
                    </div>

                    <div ref={listRef} className="thin-scrollbar min-h-0 flex-1 overflow-y-auto p-2">
                      {loading && flat.length === 0 ? (
                        <div className="space-y-1.5 p-2">
                          {Array.from({ length: 5 }).map((_, index) => (
                            <div key={index} className="shimmer h-11 rounded-[12px]" />
                          ))}
                        </div>
                      ) : flat.length === 0 ? (
                        <div className="px-4 py-10 text-center">
                          <p className="text-[14px] font-semibold text-primary">No matches for “{query.trim()}”</p>
                          <p className="mt-1 text-[13px] text-muted">
                            Try a different keyword, or search for a PDF title, collection, or chat.
                          </p>
                        </div>
                      ) : (
                        grouped.map((section) => (
                          <div key={section.group} className="mb-1.5 last:mb-0">
                            <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
                              {section.group}
                            </p>
                            {section.items.map((item) => {
                              runningIndex += 1;
                              const index = runningIndex;
                              const active = index === activeIndex;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  role="option"
                                  aria-selected={active}
                                  data-palette-index={index}
                                  onMouseMove={() => {
                                    if (activeIndex !== index) setActiveIndex(index);
                                  }}
                                  onClick={() => runItem(item)}
                                  className={cn(
                                    "flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors",
                                    active ? "bg-accent-soft" : "hover:bg-fill/60",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "grid size-8 shrink-0 place-items-center rounded-[9px] [&>svg]:size-4",
                                      active ? "bg-accent text-on-accent" : "bg-fill text-muted",
                                    )}
                                  >
                                    {item.group === "Collections" ? item.icon : <span className="contents">{item.icon}</span>}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span
                                      className={cn(
                                        "block truncate text-[14px] font-semibold leading-snug",
                                        active ? "text-accent" : "text-primary",
                                      )}
                                    >
                                      {item.label}
                                    </span>
                                    {item.subtitle ? (
                                      <span className="mt-0.5 block truncate text-[12px] text-muted">{item.subtitle}</span>
                                    ) : null}
                                  </span>
                                  {item.hint ? <Kbd>{item.hint}</Kbd> : null}
                                </button>
                              );
                            })}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="hidden items-center gap-4 border-t border-separator bg-secondary/60 px-4 py-2 text-[11.5px] text-faint sm:flex">
                      <span className="inline-flex items-center gap-1.5">
                        <Kbd>↑</Kbd>
                        <Kbd>↓</Kbd>
                        navigate
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Kbd>↵</Kbd>
                        open
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Kbd>esc</Kbd>
                        close
                      </span>
                      <span className="ml-auto inline-flex items-center gap-1.5">
                        <Clock className="size-3" />
                        {pluralize(documents.length, "PDF")} · {pluralize(conversations.length, "chat")} indexed
                      </span>
                    </div>
                  </motion.div>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </CommandPaletteContext.Provider>
  );
}

/** Small helper used by pages that show a "Search" button which opens the palette. */
export function SearchTrigger({ className }: { className?: string }) {
  const { open } = useCommandPalette();
  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        "press inline-flex h-9 items-center gap-2 rounded-full border border-separator bg-surface/80 px-3 text-[13px] font-medium text-muted shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-surface hover:text-primary",
        className,
      )}
      aria-label="Search (Command or Control + K)"
    >
      <Search className="size-4" />
      <span className="hidden sm:inline">Search</span>
      <Kbd className="hidden md:inline-flex">⌘K</Kbd>
    </button>
  );
}



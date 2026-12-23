"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, CalendarClock, Layers, Plus, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type { FlashcardDeck, FlashcardStats } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";

export default function FlashcardsPage() {
  const { toast } = useToast();
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [stats, setStats] = useState<FlashcardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [decksRes, statsRes] = await Promise.allSettled([api.flashcards.decks(), api.flashcards.stats()]);
    if (decksRes.status === "fulfilled") setDecks(decksRes.value.decks);
    else setError(errorMessage(decksRes.reason));
    if (statsRes.status === "fulfilled") setStats(statsRes.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createDeck = async () => {
    if (!title.trim()) {
      setFormError("Give your deck a title.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await api.flashcards.createDeck({ title: title.trim(), description: description.trim() || null });
      setDecks((prev) => [res.deck, ...prev]);
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      toast.success("Deck created", "Add cards manually or generate them from a document.");
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const removeDeck = async (deck: FlashcardDeck) => {
    try {
      await api.flashcards.deleteDeck(deck.id);
      setDecks((prev) => prev.filter((item) => item.id !== deck.id));
      toast.success("Deck deleted");
    } catch (err) {
      toast.error("Couldn't delete deck", errorMessage(err));
    }
  };

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-large-title text-primary">Flashcards</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Spaced-repetition review with SM-2 scheduling, generated from your documents, notes, or quiz mistakes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/study">
            <Button variant="outline" leftIcon={<CalendarClock className="size-4" />}>
              Study hub
            </Button>
          </Link>
          <Button leftIcon={<Plus className="size-4" />} onClick={() => setCreateOpen(true)}>
            New deck
          </Button>
        </div>
      </div>

      {stats ? (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total cards", value: stats.total_cards, hint: `${stats.mature_cards} mature` },
            { label: "Due now", value: stats.due_cards, hint: "Ready to review" },
            { label: "Reviewed today", value: stats.reviewed_today, hint: `${stats.reviews_this_week} this week` },
            { label: "Average ease", value: stats.average_ease.toFixed(2), hint: "SM-2 ease factor" },
          ].map((item) => (
            <div key={item.label} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
              <p className="text-[12px] font-semibold text-muted">{item.label}</p>
              <p className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.03em] text-primary tabular">
                {item.value}
              </p>
              <p className="mt-1.5 text-[11.5px] text-faint">{item.hint}</p>
            </div>
          ))}
        </div>
      ) : null}

      {error ? <InlineError message={error} className="mt-4" /> : null}

      {loading ? (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-36 w-full rounded-[20px]" />
          ))}
        </div>
      ) : decks.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<Layers />}
          title="No flashcard decks yet"
          description="Create a deck, then generate cards from one of your documents or saved notes in a single click."
          action={
            <Button leftIcon={<Plus className="size-4" />} onClick={() => setCreateOpen(true)}>
              Create your first deck
            </Button>
          }
        />
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {decks.map((deck) => (
            <div
              key={deck.id}
              className="group flex flex-col rounded-[20px] bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-float dark:border dark:border-white/[0.06] sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-10 place-items-center rounded-[13px] bg-accent-soft text-accent">
                  <BookOpenCheck className="size-[19px]" />
                </span>
                <button
                  type="button"
                  aria-label="Delete deck"
                  title="Delete deck"
                  onClick={() => void removeDeck(deck)}
                  className="press grid size-8 place-items-center rounded-full text-faint hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <Link href={`/flashcards/${deck.id}`} className="press mt-3 block">
                <h2 className="line-clamp-1 text-[16px] font-semibold tracking-[-0.01em] text-primary">{deck.title}</h2>
                {deck.description ? (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{deck.description}</p>
                ) : null}
              </Link>
              <div className="mt-4 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-semibold text-muted tabular">
                    {pluralize(deck.card_count, "card")}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11.5px] font-semibold tabular",
                      deck.due_count > 0 ? "bg-accent-soft text-accent" : "bg-success-soft text-success",
                    )}
                  >
                    {deck.due_count > 0 ? `${deck.due_count} due` : "Caught up"}
                  </span>
                </div>
                <Link href={`/flashcards/${deck.id}`}>
                  <Button size="sm" variant={deck.due_count > 0 ? "primary" : "secondary"} leftIcon={<Sparkles className="size-3.5" />}>
                    {deck.due_count > 0 ? "Review" : "Open"}
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="New flashcard deck"
        description="A deck keeps related cards together for review."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void createDeck()} loading={saving}>
              Create deck
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <InlineError message={formError} /> : null}
          <div>
            <label htmlFor="deck-title" className="mb-1.5 block text-[13px] font-medium text-muted">
              Title
            </label>
            <input
              id="deck-title"
              className="input-base"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Contract law essentials"
              maxLength={200}
            />
          </div>
          <div>
            <label htmlFor="deck-description" className="mb-1.5 block text-[13px] font-medium text-muted">
              Description <span className="font-normal text-faint">(optional)</span>
            </label>
            <textarea
              id="deck-description"
              className="input-base min-h-[84px] w-full resize-y"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this deck for?"
              maxLength={2000}
            />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

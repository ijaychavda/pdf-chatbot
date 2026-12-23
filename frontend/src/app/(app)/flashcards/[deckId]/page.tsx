"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  Download,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  WandSparkles,
  X,
} from "lucide-react";
import { api, triggerBlobDownload } from "@/lib/api";
import { cn, errorMessage, formatRelative, pluralize } from "@/lib/format";
import type { DocumentOut, Flashcard, FlashcardDeck, QuizHistoryItem, SavedNote } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";

const QUALITY_OPTIONS = [
  { value: 0, label: "Again", hint: "Blackout", tone: "bg-danger-soft text-danger" },
  { value: 3, label: "Hard", hint: "With difficulty", tone: "bg-warning-soft text-warning" },
  { value: 4, label: "Good", hint: "Correct", tone: "bg-accent-soft text-accent" },
  { value: 5, label: "Easy", hint: "Perfect", tone: "bg-success-soft text-success" },
] as const;

type SourceKind = "document" | "saved_note" | "quiz_mistakes";

export default function FlashcardDeckPage() {
  const params = useParams<{ deckId: string }>();
  const deckId = params?.deckId ?? "";
  const router = useRouter();
  const { toast } = useToast();

  const [deck, setDeck] = useState<FlashcardDeck | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<Flashcard[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [source, setSource] = useState<SourceKind>("document");
  const [sourceId, setSourceId] = useState("");
  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [quizzes, setQuizzes] = useState<QuizHistoryItem[]>([]);
  const [generating, setGenerating] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!deckId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.flashcards.cards(deckId, { limit: 300 });
      setDeck(res.deck);
      setCards(res.cards);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [deckId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openGenerate = async () => {
    setGenerateOpen(true);
    setFormError(null);
    const [docsRes, notesRes, quizzesRes] = await Promise.allSettled([
      api.documents.list({ status: "ready", limit: 100 }),
      api.saved.list({ limit: 100 }),
      api.quiz.history({ limit: 50 }),
    ]);
    if (docsRes.status === "fulfilled") {
      setDocs(docsRes.value.items);
      if (!sourceId && docsRes.value.items[0]) setSourceId(docsRes.value.items[0].id);
    }
    if (notesRes.status === "fulfilled") setNotes(notesRes.value.items);
    if (quizzesRes.status === "fulfilled") setQuizzes(quizzesRes.value.items.filter((q) => q.status === "completed"));
  };

  const sourceOptions = useMemo(() => {
    if (source === "document") return docs.map((d) => ({ id: d.id, label: d.title }));
    if (source === "saved_note") return notes.map((n) => ({ id: n.id, label: n.title }));
    return quizzes.map((q) => ({ id: q.id, label: `${q.source_titles?.join(" + ") || "Quiz"} (${Math.round(q.percentage)}%)` }));
  }, [docs, notes, quizzes, source]);

  useEffect(() => {
    if (sourceOptions.length > 0 && !sourceOptions.some((item) => item.id === sourceId)) {
      setSourceId(sourceOptions[0].id);
    } else if (sourceOptions.length === 0 && sourceId) {
      setSourceId("");
    }
  }, [sourceOptions, sourceId]);

  const generate = async () => {
    if (!sourceId) {
      setFormError(
        source === "document"
          ? "Upload and index a document first."
          : source === "saved_note"
            ? "Save a note first."
            : "Complete a quiz first.",
      );
      return;
    }
    setGenerating(true);
    setFormError(null);
    try {
      const res = await api.flashcards.generate(deckId, { source, source_id: sourceId, limit: 15 });
      toast.success("Cards generated", res.created > 0 ? `Added ${pluralize(res.created, "card")}.` : "No new cards found — duplicates were skipped.");
      setGenerateOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const addCard = async () => {
    if (!front.trim() || !back.trim()) {
      setFormError("Both the front and back are required.");
      return;
    }
    setAdding(true);
    setFormError(null);
    try {
      const res = await api.flashcards.createCard(deckId, { front: front.trim(), back: back.trim() });
      setCards((prev) => [...prev, res.card]);
      setFront("");
      setBack("");
      setAddOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const removeCard = async (card: Flashcard) => {
    try {
      await api.flashcards.deleteCard(card.id);
      setCards((prev) => prev.filter((item) => item.id !== card.id));
    } catch (err) {
      toast.error("Couldn't delete card", errorMessage(err));
    }
  };

  const startReview = async () => {
    try {
      const res = await api.flashcards.cards(deckId, { due: true, limit: 200 });
      if (res.cards.length === 0) {
        toast.info("Nothing due", "You're caught up on this deck.");
        return;
      }
      setReviewQueue(res.cards);
      setReviewIndex(0);
      setRevealed(false);
      setReviewing(true);
    } catch (err) {
      toast.error("Couldn't start review", errorMessage(err));
    }
  };

  const submitReview = async (quality: number) => {
    const current = reviewQueue[reviewIndex];
    if (!current || reviewBusy) return;
    setReviewBusy(true);
    try {
      const res = await api.flashcards.review(current.id, quality);
      setCards((prev) => prev.map((card) => (card.id === res.card.id ? res.card : card)));
      if (reviewIndex + 1 >= reviewQueue.length) {
        setReviewing(false);
        toast.success("Review complete", `You reviewed ${pluralize(reviewQueue.length, "card")}.`);
        await load();
      } else {
        setReviewIndex((index) => index + 1);
        setRevealed(false);
      }
    } catch (err) {
      toast.error("Couldn't save review", errorMessage(err));
    } finally {
      setReviewBusy(false);
    }
  };

  const exportDeck = async () => {
    try {
      const { blob, filename } = await api.flashcards.exportDeck(deckId);
      triggerBlobDownload(blob, filename || "flashcards-anki.csv");
    } catch (err) {
      toast.error("Export failed", errorMessage(err));
    }
  };

  const removeDeck = async () => {
    try {
      await api.flashcards.deleteDeck(deckId);
      router.replace("/flashcards");
    } catch (err) {
      toast.error("Couldn't delete deck", errorMessage(err));
    }
  };

  const current = reviewQueue[reviewIndex];

  if (loading) {
    return (
      <div className="page-container pt-6 sm:pt-8">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-4 h-12 w-2/3" />
        <div className="mt-6 space-y-3">
          <Skeleton className="h-24 w-full rounded-[18px]" />
          <Skeleton className="h-24 w-full rounded-[18px]" />
        </div>
      </div>
    );
  }

  if (error || !deck) {
    return (
      <div className="page-container pt-6 sm:pt-8">
        <InlineError message={error || "Deck not found."} />
        <Link href="/flashcards" className="mt-4 inline-block">
          <Button variant="outline" leftIcon={<ArrowLeft className="size-4" />}>Back to decks</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="page-container pt-6 sm:pt-8">
      <Link href="/flashcards" className="press inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-primary">
        <ArrowLeft className="size-4" /> All decks
      </Link>
      <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="truncate text-large-title text-primary">{deck.title}</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {pluralize(deck.card_count, "card")} · {deck.due_count} due
            {deck.description ? ` · ${deck.description}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="icon-sm" aria-label="Delete deck" title="Delete deck" onClick={() => void removeDeck()}>
            <Trash2 className="size-4" />
          </Button>
          <Button variant="outline" onClick={() => void exportDeck()} leftIcon={<Download className="size-4" />}>
            Anki CSV
          </Button>
          <Button variant="outline" onClick={() => { setFormError(null); setAddOpen(true); }} leftIcon={<Plus className="size-4" />}>
            Add card
          </Button>
          <Button variant="tinted" onClick={() => void openGenerate()} leftIcon={<WandSparkles className="size-4" />}>
            Generate
          </Button>
          <Button onClick={() => void startReview()} disabled={deck.due_count === 0} leftIcon={<Sparkles className="size-4" />}>
            Review {deck.due_count > 0 ? `(${deck.due_count})` : ""}
          </Button>
        </div>
      </div>

      {reviewing && current ? (
        <section className="mt-5 rounded-[24px] bg-surface p-5 shadow-float dark:border dark:border-white/[0.08] sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-faint">
              Card {reviewIndex + 1} of {reviewQueue.length}
            </span>
            <button
              type="button"
              onClick={() => setReviewing(false)}
              className="press inline-flex items-center gap-1 text-[12.5px] font-semibold text-muted hover:text-primary"
            >
              <X className="size-4" /> End review
            </button>
          </div>
          <div className="mt-4 rounded-[18px] bg-fill/50 px-5 py-8 text-center">
            <p className="text-[18px] font-semibold leading-relaxed text-primary sm:text-[20px]">{current.front}</p>
            {revealed ? (
              <div className="mt-5 border-t border-separator pt-5">
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-secondary">{current.back}</p>
                {current.page_number ? (
                  <p className="mt-2 text-[12px] font-medium text-faint">Source page {current.page_number}</p>
                ) : null}
              </div>
            ) : null}
          </div>
          {!revealed ? (
            <Button className="mt-4" size="lg" fullWidth onClick={() => setRevealed(true)} leftIcon={<RotateCcw className="size-4" />}>
              Show answer
            </Button>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {QUALITY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => void submitReview(option.value)}
                  className={cn(
                    "press flex flex-col items-center rounded-[14px] px-3 py-3 text-center transition-transform hover:scale-[1.02] disabled:opacity-50",
                    option.tone,
                  )}
                >
                  <span className="text-[14px] font-bold">{option.label}</span>
                  <span className="mt-0.5 text-[11px] font-medium opacity-80">{option.hint}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-[16px] font-semibold text-primary">All cards</h2>
          <span className="text-[12.5px] text-faint">{pluralize(cards.length, "card")}</span>
        </div>
        {cards.length === 0 ? (
          <EmptyState
            icon={<Layers />}
            title="This deck is empty"
            description="Generate cards from a document, saved note, or missed quiz answers — or add one manually."
            action={
              <Button leftIcon={<WandSparkles className="size-4" />} onClick={() => void openGenerate()}>
                Generate cards
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {cards.map((card) => (
              <div
                key={card.id}
                className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold leading-snug text-primary">{card.front}</p>
                    <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-muted">{card.back}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete card"
                    title="Delete card"
                    onClick={() => void removeCard(card)}
                    className="press grid size-8 shrink-0 place-items-center rounded-full text-faint hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                      card.due ? "bg-accent-soft text-accent" : "bg-success-soft text-success",
                    )}
                  >
                    {card.due ? <Check className="size-3" /> : null}
                    {card.due ? "Due now" : `Next ${formatRelative(card.next_review_at)}`}
                  </span>
                  <span className="rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-medium text-muted tabular">
                    ease {card.ease_factor.toFixed(2)} · interval {pluralize(card.interval_days, "day")}
                  </span>
                  {card.page_number ? (
                    <span className="rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-medium text-muted">
                      p.{card.page_number}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet
        open={generateOpen}
        onClose={() => !generating && setGenerateOpen(false)}
        title="Generate flashcards"
        description="Cards are grounded in your own content and skip duplicates automatically."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenerateOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button onClick={() => void generate()} loading={generating} leftIcon={<BookOpenCheck className="size-4" />}>
              Generate cards
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <InlineError message={formError} /> : null}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "document", label: "Document" },
                { value: "saved_note", label: "Saved note" },
                { value: "quiz_mistakes", label: "Quiz mistakes" },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setSource(item.value);
                  setSourceId("");
                  setFormError(null);
                }}
                className={cn(
                  "press rounded-[13px] border px-3 py-2.5 text-[13px] font-semibold transition-colors",
                  source === item.value
                    ? "border-accent/40 bg-accent-soft text-accent"
                    : "border-separator bg-surface text-muted hover:bg-fill",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">Choose a source</label>
            {sourceOptions.length === 0 ? (
              <p className="rounded-[12px] bg-warning-soft px-3.5 py-2.5 text-[12.5px] font-medium text-secondary">
                {source === "document"
                  ? "No ready documents available."
                  : source === "saved_note"
                    ? "No saved notes available."
                    : "No completed quizzes available."}
              </p>
            ) : (
              <select
                className="input-base w-full"
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
              >
                {sourceOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </Sheet>

      <Sheet
        open={addOpen}
        onClose={() => !adding && setAddOpen(false)}
        title="Add a card"
        description="Write a prompt on the front and the answer on the back."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancel
            </Button>
            <Button onClick={() => void addCard()} loading={adding}>
              Add card
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <InlineError message={formError} /> : null}
          <div>
            <label htmlFor="card-front" className="mb-1.5 block text-[13px] font-medium text-muted">
              Front
            </label>
            <textarea
              id="card-front"
              className="input-base min-h-[80px] w-full resize-y"
              value={front}
              onChange={(event) => setFront(event.target.value)}
              placeholder="Question or prompt"
            />
          </div>
          <div>
            <label htmlFor="card-back" className="mb-1.5 block text-[13px] font-medium text-muted">
              Back
            </label>
            <textarea
              id="card-back"
              className="input-base min-h-[120px] w-full resize-y"
              value={back}
              onChange={(event) => setBack(event.target.value)}
              placeholder="Answer"
            />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

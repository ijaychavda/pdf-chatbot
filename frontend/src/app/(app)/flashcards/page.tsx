"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/providers";
import { EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import {
  createFlashcardDeck,
  deleteFlashcardDeck,
  downloadFlashcardExport,
  generateFlashcards,
  listDocuments,
  listFlashcardDecks,
  listFlashcards,
  reviewFlashcard,
} from "@/lib/backend";
import type { PdfDocument } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function FlashcardsPage() {
  const { toast } = useToast();
  const [decks, setDecks] = useState<Array<Record<string, unknown>>>([]);
  const [docs, setDocs] = useState<PdfDocument[]>([]);
  const [deckId, setDeckId] = useState<string>("");
  const [cards, setCards] = useState<Array<Record<string, unknown>>>([]);
  const [title, setTitle] = useState("");
  const [sourceDoc, setSourceDoc] = useState("");
  const [showBack, setShowBack] = useState<Record<string, boolean>>({});

  const loadDecks = useCallback(async () => {
    try {
      const res = await listFlashcardDecks();
      const list = res.decks || [];
      setDecks(list);
      setDeckId((prev) => {
        if (prev && list.some((deck) => String(deck.id) === prev)) return prev;
        return list[0] ? String(list[0].id) : "";
      });
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [toast]);

  const loadCards = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const res = await listFlashcards(id);
      setCards(res.cards || []);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }, [toast]);

  useEffect(() => {
    void loadDecks();
    listDocuments({ status: "ready" }).then((res) => {
      setDocs(res.documents);
      if (res.documents[0]) setSourceDoc(res.documents[0].id);
    }).catch(() => {});
  }, [loadDecks]);

  useEffect(() => {
    setShowBack({});
    if (deckId) void loadCards(deckId);
    else setCards([]);
  }, [deckId, loadCards]);

  const createDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const res = await createFlashcardDeck({ title: title.trim() });
      setTitle("");
      await loadDecks();
      setDeckId(String(res.deck.id));
      toast("Deck created", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const generate = async () => {
    if (!deckId || !sourceDoc) return;
    try {
      const res = await generateFlashcards(deckId, "document", sourceDoc, 12);
      toast(`Generated ${res.created} flashcards`, "success");
      await loadDecks();
      await loadCards(deckId);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const review = async (cardId: string, quality: number) => {
    try {
      await reviewFlashcard(cardId, quality);
      await loadCards(deckId);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const removeDeck = async (id: string) => {
    if (!window.confirm("Delete this flashcard deck?")) return;
    try {
      await deleteFlashcardDeck(id);
      setDeckId((prev) => (prev === id ? "" : prev));
      setCards((prev) => (deckId === id ? [] : prev));
      await loadDecks();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="apple-title text-[34px] sm:text-[44px]">Flashcards</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
          Spaced-repetition decks generated from your PDFs.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-3">
          <form onSubmit={createDeck} className="ios-card p-3 flex gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New deck title" className="ios-input flex-1 min-w-0 px-3 py-2 text-[13px]" />
            <button type="submit" className="ios-btn-primary rounded-full px-3 py-2 text-[12.5px]"><Plus className="h-3.5 w-3.5" /></button>
          </form>
          <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
            {decks.map((deck) => (
              <div key={String(deck.id)} className={cn("flex items-center gap-2 px-3.5 py-3", deckId === String(deck.id) && "bg-[var(--accent-soft)]")}>
                <button onClick={() => setDeckId(String(deck.id))} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-[13.5px] font-semibold">{String(deck.title || "")}</p>
                  <p className="text-[11.5px] text-[var(--text-tertiary)]">{String(deck.card_count ?? 0)} cards · {String(deck.due_count ?? 0)} due</p>
                </button>
                <button
                  onClick={async () => {
                    try {
                      await downloadFlashcardExport(String(deck.id), String(deck.title || "flashcards"));
                    } catch (err) {
                      toast((err as Error).message, "error");
                    }
                  }}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  Export CSV
                </button>
                <button onClick={() => void removeDeck(String(deck.id))} className="text-[var(--text-tertiary)] hover:text-[var(--danger)]"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            {decks.length === 0 ? <p className="px-4 py-6 text-center text-[12.5px] text-[var(--text-tertiary)]">No decks yet.</p> : null}
          </div>
        </aside>
        <section className="lg:col-span-8 space-y-3">
          <div className="ios-card flex flex-wrap items-center gap-2 p-3">
            <select value={sourceDoc} onChange={(e) => setSourceDoc(e.target.value)} className="rounded-full bg-[var(--bg-secondary)] px-3 py-1.5 text-[12.5px] font-semibold outline-none">
              {docs.map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
            </select>
            <button onClick={() => void generate()} disabled={!deckId || !sourceDoc} className="ios-btn-secondary rounded-full px-4 py-1.5 text-[12.5px] font-semibold disabled:opacity-40">
              Generate cards
            </button>
          </div>
          {cards.length === 0 ? (
            <EmptyState icon={<BookOpenCheck className="h-6 w-6" />} title="No cards" description="Create a deck, pick a PDF, and generate cards." />
          ) : (
            <div className="space-y-3">
              {cards.map((card) => {
                const open = showBack[String(card.id)];
                return (
                  <div key={String(card.id)} className="ios-card p-4 space-y-3">
                    <button onClick={() => setShowBack((p) => ({ ...p, [String(card.id)]: !open }))} className="w-full text-left">
                      <p className="text-[14.5px] font-semibold">{String(card.front || "")}</p>
                      {open ? <p className="mt-2 whitespace-pre-wrap text-[13.5px] text-[var(--text-secondary)]">{String(card.back || "")}</p> : <p className="mt-1 text-[12px] text-[var(--accent)]">Show answer</p>}
                    </button>
                    {open ? (
                      <div className="flex flex-wrap gap-1.5 border-t border-[var(--separator)] pt-3">
                        {[0, 1, 2, 3, 4, 5].map((q) => (
                          <button key={q} onClick={() => void review(String(card.id), q)} className="rounded-full bg-[var(--bg-secondary)] px-2.5 py-1 text-[11.5px] font-semibold hover:bg-[var(--accent-soft)]">
                            {q} {q < 3 ? "Again" : q < 5 ? "Good" : "Easy"}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

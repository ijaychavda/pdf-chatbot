"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Brain,
  CalendarClock,
  Flame,
  GraduationCap,
  Layers,
  Play,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type { Flashcard, FlashcardStats, StudyAnalytics } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

export default function StudyPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [analytics, setAnalytics] = useState<StudyAnalytics | null>(null);
  const [stats, setStats] = useState<FlashcardStats | null>(null);
  const [due, setDue] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [buildingWeak, setBuildingWeak] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [analyticsRes, statsRes, dueRes] = await Promise.allSettled([
      api.quiz.studyAnalytics(),
      api.flashcards.stats(),
      api.flashcards.due(8),
    ]);
    if (analyticsRes.status === "fulfilled") setAnalytics(analyticsRes.value);
    else setError(errorMessage(analyticsRes.reason));
    if (statsRes.status === "fulfilled") setStats(statsRes.value);
    if (dueRes.status === "fulfilled") setDue(dueRes.value.cards);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const drillWeakAreas = async () => {
    setBuildingWeak(true);
    try {
      const attempt = await api.quiz.generateWeakAreas();
      toast.success("Weak-area quiz ready", "Good luck — this quiz targets your lowest-scoring topics.");
      router.push(`/quiz/attempt/${attempt.quiz_id}`);
    } catch (err) {
      toast.error("Couldn't build weak-area quiz", errorMessage(err));
    } finally {
      setBuildingWeak(false);
    }
  };

  const trend = analytics?.trendline ?? [];
  const maxPct = Math.max(100, ...trend.map((item) => item.percentage));
  const mastery = analytics?.topic_mastery ?? [];

  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-soft px-2.5 py-1 text-[12px] font-semibold text-indigo">
            <Brain className="size-3.5" /> Study hub
          </div>
          <h1 className="text-large-title text-primary">Study dashboard</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Track quiz mastery, drill weak topics, and keep your flashcard reviews on schedule.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/flashcards">
            <Button variant="outline" leftIcon={<Layers className="size-4" />}>Flashcards</Button>
          </Link>
          <Link href="/quiz">
            <Button leftIcon={<GraduationCap className="size-4" />}>New quiz</Button>
          </Link>
        </div>
      </div>

      {error ? <InlineError message={error} className="mt-4" /> : null}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Quizzes taken",
            value: analytics?.quizzes_taken ?? 0,
            hint: analytics?.trendline.length ? `Latest ${Math.round(analytics.trendline[analytics.trendline.length - 1].percentage)}%` : "No attempts yet",
            icon: <GraduationCap className="size-4" />,
            tone: "bg-accent-soft text-accent",
          },
          {
            label: "Weekly streak",
            value: analytics?.weekly_streak_days ?? 0,
            hint: "Consecutive study days",
            icon: <Flame className="size-4" />,
            tone: "bg-warning-soft text-warning",
          },
          {
            label: "Cards due",
            value: stats?.due_cards ?? 0,
            hint: stats ? `${stats.reviewed_today} reviewed today` : undefined,
            icon: <CalendarClock className="size-4" />,
            tone: "bg-success-soft text-success",
          },
          {
            label: "Average ease",
            value: stats ? stats.average_ease.toFixed(2) : "—",
            hint: stats ? `${stats.total_cards} total cards` : undefined,
            icon: <TrendingUp className="size-4" />,
            tone: "bg-indigo-soft text-indigo",
          },
        ].map((item) => (
          <div key={item.label} className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[12px] font-semibold text-muted">{item.label}</span>
              <span className={cn("grid size-8 place-items-center rounded-[10px]", item.tone)}>{item.icon}</span>
            </div>
            {loading ? (
              <Skeleton className="mt-3 h-7 w-16" />
            ) : (
              <p className="mt-2 text-[27px] font-bold leading-none tracking-[-0.03em] text-primary tabular">{item.value}</p>
            )}
            <p className="mt-2 truncate text-[11.5px] text-faint">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-semibold text-primary">Score trend</h2>
              <p className="mt-0.5 text-[12.5px] text-muted">Your last {pluralize(trend.length, "completed quiz", "completed quizzes")}</p>
            </div>
            <Button
              size="sm"
              variant="tinted"
              loading={buildingWeak}
              disabled={(analytics?.quizzes_taken ?? 0) === 0}
              onClick={() => void drillWeakAreas()}
              leftIcon={<Target className="size-3.5" />}
            >
              Drill weak areas
            </Button>
          </div>
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : trend.length === 0 ? (
            <EmptyState
              compact
              icon={<GraduationCap />}
              title="No quiz history yet"
              description="Complete a quiz to unlock score trends and weak-area drills."
              action={
                <Link href="/quiz">
                  <Button size="sm">Take a quiz</Button>
                </Link>
              }
            />
          ) : (
            <div className="flex h-44 items-end gap-2">
              {trend.slice(-14).map((item) => (
                <div key={item.id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-[10.5px] font-semibold tabular text-muted">{Math.round(item.percentage)}%</span>
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className={cn(
                        "w-full max-w-[36px] rounded-t-[8px] transition-all",
                        item.percentage >= 70 ? "bg-success" : item.percentage >= 50 ? "bg-warning" : "bg-danger",
                      )}
                      style={{ height: `${Math.max(6, (item.percentage / maxPct) * 100)}%` }}
                      title={`${item.title}: ${Math.round(item.percentage)}%`}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] text-faint">
                    {item.completed_at ? new Date(item.completed_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
          <h2 className="text-[15.5px] font-semibold text-primary">Topic mastery</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Sorted from weakest to strongest.</p>
          {loading ? (
            <div className="mt-4 space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : mastery.length === 0 ? (
            <EmptyState compact icon={<Target />} title="Mastery appears after your first quiz" />
          ) : (
            <div className="mt-4 space-y-3">
              {mastery.slice(0, 8).map((topic) => (
                <div key={topic.topic}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-medium text-primary">{topic.topic}</span>
                    <span className="shrink-0 font-semibold tabular text-muted">
                      {Math.round(topic.accuracy)}% · {topic.correct}/{topic.total}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-fill">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        topic.accuracy >= 70 ? "bg-success" : topic.accuracy >= 50 ? "bg-warning" : "bg-danger",
                      )}
                      style={{ width: `${Math.max(3, topic.accuracy)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15.5px] font-semibold text-primary">Due flashcards</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">A quick review queue across all your decks.</p>
          </div>
          <Link href="/flashcards">
            <Button size="sm" variant="secondary">Open decks</Button>
          </Link>
        </div>
        {loading ? (
          <Skeleton className="h-20 w-full" />
        ) : due.length === 0 ? (
          <EmptyState compact icon={<Sparkles />} title="No cards due right now" description="You're caught up. New cards become due according to SM-2 intervals." />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {due.map((card) => (
              <Link
                key={card.id}
                href={`/flashcards/${card.deck_id}`}
                className="press flex items-center gap-3 rounded-[14px] bg-fill/50 px-3.5 py-3 transition-colors hover:bg-fill"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-accent-soft text-accent">
                  <Play className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-primary">{card.front}</span>
                  <span className="mt-0.5 block text-[11.5px] text-faint">
                    ease {card.ease_factor.toFixed(2)} · interval {pluralize(card.interval_days, "day")}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

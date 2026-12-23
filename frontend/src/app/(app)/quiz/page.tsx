"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CircleAlert,
  Clock,
  GraduationCap,
  ListChecks,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatDateTime, formatNumber, formatRelative, pluralize } from "@/lib/format";
import type { QuizConfig, QuizHistoryItem, QuizStats } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/sheet";
import { Badge, ProgressBar, ProgressRing } from "@/components/ui/status-badge";
import { EmptyState, InlineError, SectionHeader, Skeleton } from "@/components/ui/feedback";
import { formatDuration, percentText, scoreTone, toQuizPayload } from "@/components/quiz/quiz-ui";

const QUICK_START_CONFIG: QuizConfig = {
  question_count: 10,
  difficulty: "mixed",
  question_type: "mixed",
  include_timer: false,
  source_scope: "all_pdfs",
  selected_pdf_ids: [],
  collection_id: null,
};

function StatCard({
  icon,
  tint,
  label,
  value,
  sub,
  progress,
  progressTone,
}: {
  icon: ReactNode;
  tint: string;
  label: string;
  value: string;
  sub: string;
  progress?: number;
  progressTone?: "accent" | "success" | "danger" | "warning";
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-[var(--card-pad)]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-semibold leading-snug text-muted">{label}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] [&>svg]:size-4", tint)}>{icon}</span>
      </div>
      <p className="mt-2 text-[28px] font-bold leading-none tracking-[-0.03em] text-primary tabular">{value}</p>
      <p className="mt-2 truncate text-[12px] leading-snug text-muted" title={sub}>
        {sub}
      </p>
      {progress !== undefined ? <ProgressBar value={progress} tone={progressTone} className="mt-2.5 h-1.5" /> : null}
    </div>
  );
}

function QuizHubSkeleton() {
  return (
    <div className="page-container pt-6 sm:pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-9 w-44" />
          <Skeleton className="mt-2.5 h-4 w-72 max-w-[70vw]" />
        </div>
        <Skeleton className="hidden h-10 w-32 rounded-full lg:block" />
      </div>
      <Skeleton className="mt-5 h-[168px] w-full rounded-[24px] sm:mt-6" />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-4 h-8 w-16" />
            <Skeleton className="mt-3 h-3 w-28" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-8 mb-3 h-6 w-40" />
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, index) => (
          <Skeleton key={index} className="h-[104px] w-full rounded-[20px]" />
        ))}
      </div>
    </div>
  );
}

function HistoryCard({
  item,
  retaking,
  onRetake,
  onDelete,
}: {
  item: QuizHistoryItem;
  retaking: boolean;
  onRetake: () => void;
  onDelete: () => void;
}) {
  const titles = item.source_titles ?? [];
  const mainTitle = titles.length > 0 ? titles.slice(0, 2).join(" + ") : "Practice quiz";
  const extra = titles.length > 2 ? ` +${titles.length - 2} more` : "";
  const tone = scoreTone(item.percentage);
  const toneText = tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-danger";

  return (
    <article className="rounded-[20px] bg-surface p-4 shadow-card transition-shadow dark:border dark:border-white/[0.06] sm:p-5">
      <div className="flex flex-wrap items-start gap-4">
        <ProgressRing value={item.percentage} size={56} stroke={5} className="shrink-0">
          <span className={cn("text-[13px] font-bold tabular", toneText)}>{percentText(item.percentage)}</span>
        </ProgressRing>

        <div className="min-w-0 flex-1 basis-[220px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3
              className="min-w-0 max-w-full truncate text-[15.5px] font-semibold leading-snug tracking-[-0.01em] text-primary"
              title={titles.join(" + ")}
            >
              {mainTitle}
              {extra}
            </h3>
            {item.passed ? (
              <Badge tone="success">Passed</Badge>
            ) : (
              <Badge tone="warning">Needs review</Badge>
            )}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-muted">
            <span>
              Score{" "}
              <span className="font-semibold text-primary tabular">
                {item.score}/{item.total}
              </span>
            </span>
            <span aria-hidden className="text-faint">
              ·
            </span>
            <span>{pluralize(item.question_count, "question")}</span>
            {item.time_taken_seconds != null ? (
              <>
                <span aria-hidden className="text-faint">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" />
                  {formatDuration(item.time_taken_seconds)}
                </span>
              </>
            ) : null}
            <span aria-hidden className="text-faint">
              ·
            </span>
            <span title={formatDateTime(item.completed_at)}>{formatRelative(item.completed_at)}</span>
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Link
            href={`/quiz/result/${item.id}`}
            className="press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent-soft px-4 text-[13px] font-semibold text-accent transition-colors hover:brightness-95 sm:flex-none"
          >
            Review
            <ArrowRight className="size-3.5" />
          </Link>
          <Button
            variant="secondary"
            size="sm"
            className="h-9 rounded-full"
            leftIcon={<RefreshCw className="size-3.5" />}
            loading={retaking}
            disabled={retaking}
            onClick={onRetake}
          >
            Retake
          </Button>
          <button
            type="button"
            onClick={onDelete}
            disabled={retaking}
            aria-label="Delete quiz attempt"
            title="Delete attempt"
            className="press grid size-9 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-40"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function QuizHubPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [history, setHistory] = useState<QuizHistoryItem[]>([]);
  const [stats, setStats] = useState<QuizStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [quickStarting, setQuickStarting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QuizHistoryItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [historyRes, statsRes] = await Promise.all([
          api.quiz.history({ limit: 50 }),
          api.quiz.stats(),
        ]);
        if (cancelled) return;
        setHistory(historyRes.items);
        setStats(statsRes);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadedOnce(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleQuickStart = useCallback(async () => {
    if (quickStarting) return;
    setQuickStarting(true);
    try {
      const attempt = await api.quiz.generate(QUICK_START_CONFIG);
      router.push(`/quiz/attempt/${attempt.quiz_id}`);
    } catch (err) {
      toast.error("Couldn't start a quick quiz", errorMessage(err));
      setQuickStarting(false);
    }
  }, [quickStarting, router, toast]);

  const handleRetake = useCallback(
    async (item: QuizHistoryItem) => {
      if (retakeId) return;
      setRetakeId(item.id);
      try {
        const previous = await api.quiz.get(item.id);
        const fresh = await api.quiz.generate(toQuizPayload(previous.config));
        router.push(`/quiz/attempt/${fresh.quiz_id}`);
      } catch (err) {
        toast.error("Couldn't generate a retake", errorMessage(err));
        setRetakeId(null);
      }
    },
    [retakeId, router, toast],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await api.quiz.remove(deleteTarget.id);
      setDeleteTarget(null);
      toast.success("Quiz deleted", "The attempt was removed from your history.");
      setReloadKey((value) => value + 1);
    } catch (err) {
      toast.error("Couldn't delete quiz", errorMessage(err));
    }
  }, [deleteTarget, toast]);

  if (!loadedOnce && loading) return <QuizHubSkeleton />;

  if (!loadedOnce && error) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load your quizzes"
          description={error}
          action={
            <Button onClick={() => setReloadKey((value) => value + 1)} loading={loading}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const taken = stats?.quizzes_taken ?? 0;
  const hasStats = taken > 0 && stats !== null;
  const accuracy =
    stats && stats.questions_answered > 0 ? (stats.correct_answers / stats.questions_answered) * 100 : 0;

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">Quizzes</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            Exam practice built from your PDFs
            <span className="mx-1.5 text-faint">·</span>
            Every answer cites its source page
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/quiz/create"
            className="press hidden h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover sm:inline-flex"
          >
            <Plus className="size-4" strokeWidth={2.6} />
            New quiz
          </Link>
          <HeaderActions className="hidden lg:flex" />
        </div>
      </header>

      {error ? (
        <InlineError message={`Couldn't refresh quizzes: ${error}`} className="mt-4" />
      ) : null}

      {/* Hero CTA */}
      <section
        aria-label="Create a quiz"
        className="relative mt-5 overflow-hidden rounded-[24px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:mt-6 sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-accent-soft blur-2xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 right-24 size-56 rounded-full bg-indigo-soft blur-2xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-[16px] bg-gradient-to-br from-accent to-indigo text-white shadow-sm">
              <GraduationCap className="size-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold leading-tight tracking-[-0.015em] text-primary sm:text-[22px]">
                Turn your PDFs into a practice exam
              </h2>
              <p className="mt-1.5 max-w-[560px] text-[13.5px] leading-relaxed text-muted">
                Generate MCQs, true/false and short-answer questions straight from your indexed PDFs. Questions are
                grounded in the document text and include page citations, so you can revise with confidence.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
            <Link
              href="/quiz/create"
              className="press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[14.5px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover"
            >
              <Plus className="size-4" strokeWidth={2.6} />
              Create a quiz
            </Link>
            <Button
              variant="outline"
              className="h-11 rounded-full"
              leftIcon={<Sparkles className="size-4" />}
              loading={quickStarting}
              onClick={() => void handleQuickStart()}
            >
              Quick 10-question mix
            </Button>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Quiz statistics">
        <StatCard
          icon={<ListChecks />}
          tint="bg-accent-soft text-accent"
          label="Quizzes taken"
          value={formatNumber(taken)}
          sub={hasStats ? `Completed ${pluralize(taken, "attempt")}` : "No completed quizzes yet"}
        />
        <StatCard
          icon={<TrendingUp />}
          tint="bg-indigo-soft text-indigo"
          label="Average score"
          value={hasStats && stats ? percentText(stats.average_score) : "—"}
          sub={hasStats ? "Across all completed quizzes" : "Your average will appear here"}
          progress={hasStats ? stats?.average_score : undefined}
          progressTone={hasStats && stats ? scoreTone(stats.average_score) : undefined}
        />
        <StatCard
          icon={<Trophy />}
          tint="bg-warning-soft text-warning"
          label="Best score"
          value={hasStats && stats ? percentText(stats.best_score) : "—"}
          sub={hasStats ? "Personal best so far" : "Take a quiz to set a record"}
          progress={hasStats ? stats?.best_score : undefined}
          progressTone={hasStats && stats ? scoreTone(stats.best_score) : undefined}
        />
        <StatCard
          icon={<Target />}
          tint="bg-success-soft text-success"
          label="Correct answers"
          value={stats && hasStats ? formatNumber(stats.correct_answers) : "—"}
          sub={
            stats && hasStats
              ? `Out of ${pluralize(stats.questions_answered, "question")}`
              : "Correct answers across quizzes"
          }
          progress={hasStats ? accuracy : undefined}
          progressTone={hasStats ? scoreTone(accuracy) : undefined}
        />
      </section>

      {/* History */}
      <section className="mt-8" aria-label="Quiz history" aria-busy={loading}>
        <SectionHeader
          title="Recent attempts"
          subtitle={
            history.length > 0
              ? `${history.length === 1 ? "1 completed quiz" : `${history.length} completed quizzes`} — review answers or retake a similar set`
              : "Your completed quizzes will show up here"
          }
          action={
            loading && loadedOnce ? (
              <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-accent">
                <span
                  className="size-3.5 animate-spin rounded-full border-2 border-accent/30 border-t-accent"
                  aria-hidden
                />
                Refreshing…
              </span>
            ) : undefined
          }
        />

        {history.length === 0 ? (
          <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            <EmptyState
              icon={<GraduationCap />}
              title="No quizzes yet"
              description="Generate your first quiz from the PDFs in your library. Pick the PDFs, choose your format, and get instant practice questions with answers explained and cited to the exact page."
              action={
                <>
                  <Link
                    href="/quiz/create"
                    className="press inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover"
                  >
                    <Plus className="size-4" strokeWidth={2.6} />
                    Create your first quiz
                  </Link>
                  <Link
                    href="/library"
                    className="press inline-flex h-10 items-center gap-2 rounded-full bg-fill px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-fill-strong"
                  >
                    Browse library
                  </Link>
                </>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item) => (
              <HistoryCard
                key={item.id}
                item={item}
                retaking={retakeId === item.id}
                onRetake={() => void handleRetake(item)}
                onDelete={() => setDeleteTarget(item)}
              />
            ))}
            {history.length >= 50 ? (
              <p className="px-1 pt-1 text-center text-[12px] text-faint">Showing your 50 most recent quizzes.</p>
            ) : null}
          </div>
        )}
      </section>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this quiz attempt?"
        description={
          <>
            <span className="font-semibold text-primary">
              {deleteTarget
                ? `${deleteTarget.score}/${deleteTarget.total} (${percentText(deleteTarget.percentage)})`
                : "This attempt"}
            </span>{" "}
            will be removed from your quiz history and stats. Your PDFs are not affected.
          </>
        }
        confirmLabel="Delete attempt"
        tone="danger"
        onConfirm={handleDelete}
      />
    </div>
  );
}

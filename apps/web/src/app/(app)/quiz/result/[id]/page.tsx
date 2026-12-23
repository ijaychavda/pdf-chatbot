"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  FileText,
  Layers,
  Lightbulb,
  ListChecks,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, formatDateTime, pluralize } from "@/lib/format";
import type {
  QuizAttemptOut,
  QuizQuestionResult,
  QuizResult,
} from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Badge, ProgressBar, ProgressRing } from "@/components/ui/status-badge";
import {
  DIFFICULTY_LABEL,
  DIFFICULTY_TONE,
  TYPE_LABEL,
  TYPE_SETTING_LABEL,
  TYPE_TONE,
  buildMistakesMarkdown,
  formatDuration,
  optionLabelFromDisplay,
  percentText,
  scoreHeadline,
  scoreSummaryText,
  scoreTone,
  toQuizPayload,
} from "@/components/quiz/quiz-ui";

type ReviewFilter = "all" | "incorrect" | "correct";

function toneTextClass(percentage: number): string {
  const tone = scoreTone(percentage);
  return tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-danger";
}

function ResultSkeleton() {
  return (
    <div className="page-container pt-5 sm:pt-7">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-3 h-9 w-52" />
          <Skeleton className="mt-2.5 h-4 w-72 max-w-[70vw]" />
        </div>
        <Skeleton className="hidden h-10 w-32 rounded-full lg:block" />
      </div>
      <div className="mt-5 flex flex-col items-center gap-6 rounded-[24px] bg-surface p-6 shadow-card dark:border dark:border-white/[0.06] sm:flex-row sm:p-7">
        <Skeleton className="size-[144px] shrink-0 rounded-full" />
        <div className="w-full flex-1">
          <Skeleton className="mx-auto h-5 w-40 rounded-full sm:mx-0" />
          <Skeleton className="mx-auto mt-4 h-8 w-64 sm:mx-0" />
          <Skeleton className="mx-auto mt-3 h-4 w-full max-w-[440px] sm:mx-0" />
          <div className="mt-5 flex justify-center gap-2 sm:justify-start">
            <Skeleton className="h-10 w-36 rounded-full" />
            <Skeleton className="h-10 w-36 rounded-full" />
          </div>
        </div>
      </div>
      <Skeleton className="mt-5 h-[132px] w-full rounded-[22px]" />
      <div className="mt-8 space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-[220px] w-full rounded-[20px]" />
        <Skeleton className="h-[220px] w-full rounded-[20px]" />
      </div>
    </div>
  );
}

function QuestionReviewCard({ number, question }: { number: number; question: QuizQuestionResult }) {
  const status = question.is_correct
    ? { label: "Correct", tone: "success" as const, icon: <Check className="size-3" strokeWidth={3} /> }
    : question.selected_answer === null
      ? { label: "Not answered", tone: "warning" as const, icon: <CircleAlert className="size-3" /> }
      : { label: "Incorrect", tone: "danger" as const, icon: <X className="size-3" strokeWidth={3} /> };

  return (
    <article className="rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="gray">Q{number}</Badge>
        <Badge tone={TYPE_TONE[question.question_type]}>{TYPE_LABEL[question.question_type]}</Badge>
        <Badge tone={DIFFICULTY_TONE[question.difficulty]}>{DIFFICULTY_LABEL[question.difficulty]}</Badge>
        <span className="ml-auto">
          <Badge tone={status.tone} icon={status.icon}>
            {status.label}
          </Badge>
        </span>
      </div>

      <h3 className="mt-3 text-[16px] font-semibold leading-snug tracking-[-0.01em] text-primary sm:text-[17px]">
        {question.question}
      </h3>

      {question.question_type === "mcq" && Object.keys(question.options).length > 0 ? (
        <div className="mt-4 space-y-2">
          {(() => {
            const correctLabel = optionLabelFromDisplay(question.correct_answer, question.options);
            const selectedLabel = optionLabelFromDisplay(question.selected_answer, question.options);
            return Object.entries(question.options).map(([label, text]) => {
              const isCorrectOption = label === correctLabel;
              const isSelectedOption = label === selectedLabel;
              return (
                <div
                  key={label}
                  className={cn(
                    "flex items-start gap-3 rounded-[14px] border px-3.5 py-3",
                    isCorrectOption
                      ? "border-success/40 bg-success-soft"
                      : isSelectedOption
                        ? "border-danger/40 bg-danger-soft"
                        : "border-separator bg-secondary/40",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-bold",
                      isCorrectOption
                        ? "bg-success text-white"
                        : isSelectedOption
                          ? "bg-danger text-white"
                          : "bg-fill text-muted",
                    )}
                  >
                    {label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium leading-snug text-primary">{text}</p>
                    {isCorrectOption || isSelectedOption ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                        {isCorrectOption ? <span className="text-success">Correct answer</span> : null}
                        {isSelectedOption ? (
                          <span className={isCorrectOption ? "text-success" : "text-danger"}>
                            {isCorrectOption ? "· Your answer" : "Your answer"}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {isCorrectOption ? (
                    <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.8} />
                  ) : isSelectedOption ? (
                    <X className="mt-0.5 size-[18px] shrink-0 text-danger" strokeWidth={2.8} />
                  ) : null}
                </div>
              );
            });
          })()}
        </div>
      ) : question.question_type === "true_false" ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {(["True", "False"] as const).map((value) => {
            const isCorrectOption = question.correct_answer === value;
            const isSelectedOption = question.selected_answer === value;
            return (
              <div
                key={value}
                className={cn(
                  "flex items-center gap-3 rounded-[14px] border px-3.5 py-3",
                  isCorrectOption
                    ? "border-success/40 bg-success-soft"
                    : isSelectedOption
                      ? "border-danger/40 bg-danger-soft"
                      : "border-separator bg-secondary/40",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full",
                    isCorrectOption
                      ? "bg-success text-white"
                      : isSelectedOption
                        ? "bg-danger text-white"
                        : "bg-fill text-muted",
                  )}
                >
                  {isCorrectOption ? (
                    <Check className="size-3.5" strokeWidth={3} />
                  ) : isSelectedOption ? (
                    <X className="size-3.5" strokeWidth={3} />
                  ) : value === "True" ? (
                    <Check className="size-3.5" strokeWidth={2.6} />
                  ) : (
                    <X className="size-3.5" strokeWidth={2.6} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold leading-snug text-primary">{value}</p>
                  {isCorrectOption || isSelectedOption ? (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                      {isCorrectOption ? <span className="text-success">Correct answer</span> : null}
                      {isSelectedOption ? (
                        <span className={isCorrectOption ? "text-success" : "text-danger"}>
                          {isCorrectOption ? "· Your answer" : "Your answer"}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div
            className={cn(
              "rounded-[14px] border px-3.5 py-3",
              question.is_correct ? "border-success/40 bg-success-soft" : "border-danger/40 bg-danger-soft",
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Your answer</p>
            <p className="mt-1 break-words text-[14.5px] font-medium leading-snug text-primary">
              {question.selected_answer ?? "Not answered"}
            </p>
          </div>
          <div className="rounded-[14px] border border-success/40 bg-success-soft px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Correct answer</p>
            <p className="mt-1 break-words text-[14.5px] font-medium leading-snug text-primary">
              {question.correct_answer}
            </p>
          </div>
        </div>
      )}

      {question.explanation ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-fill/60 px-3.5 py-3">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">Explanation</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-primary">{question.explanation}</p>
          </div>
        </div>
      ) : null}

      {question.source_document || question.source_page ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-muted">
          <FileText className="size-3.5 shrink-0 text-accent" />
          {question.source_document ? (
            <span className="font-semibold text-primary">{question.source_document}</span>
          ) : null}
          {question.source_page ? (
            <>
              <span aria-hidden className="text-faint">
                ·
              </span>
              <span>Page {question.source_page}</span>
            </>
          ) : null}
          {question.source_section ? (
            <>
              <span aria-hidden className="text-faint">
                ·
              </span>
              <span>{question.source_section}</span>
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export default function QuizResultPage() {
  const params = useParams<{ id: string | string[] }>();
  const rawId = params?.id;
  const quizId = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");
  const router = useRouter();
  const { toast } = useToast();

  const [attempt, setAttempt] = useState<QuizAttemptOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [savingMistakes, setSavingMistakes] = useState(false);
  const [mistakesSaved, setMistakesSaved] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!quizId) {
      setError("Missing quiz id.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.quiz
      .get(quizId)
      .then((data) => {
        if (cancelled) return;
        if (!data.result || data.status !== "completed") {
          router.replace(`/quiz/attempt/${quizId}`);
          return;
        }
        setAttempt(data);
        setFilter("all");
        setMistakesSaved(false);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [quizId, router, reloadKey]);

  const result: QuizResult | null = attempt?.result ?? null;

  const numbered = useMemo(
    () => (result ? result.questions_details.map((q, index) => ({ q, number: index + 1 })) : []),
    [result],
  );

  const incorrectCount = useMemo(() => numbered.filter((entry) => !entry.q.is_correct).length, [numbered]);
  const correctCount = numbered.length - incorrectCount;

  const filtered = useMemo(() => {
    if (filter === "incorrect") return numbered.filter((entry) => !entry.q.is_correct);
    if (filter === "correct") return numbered.filter((entry) => entry.q.is_correct);
    return numbered;
  }, [filter, numbered]);

  const handleSaveMistakes = useCallback(async () => {
    if (!result || savingMistakes || mistakesSaved) return;
    const mistakes = result.questions_details.filter((q) => !q.is_correct);
    if (mistakes.length === 0) return;
    setSavingMistakes(true);
    try {
      const dateLabel = attempt?.completed_at ? formatDateTime(attempt.completed_at) : new Date().toLocaleDateString();
      const title = `Quiz mistakes — ${result.score}/${result.total} (${dateLabel})`;
      const content = buildMistakesMarkdown(result);
      const res = await api.saved.create({ title, content, tags: ["quiz", "mistakes"] });
      setMistakesSaved(true);
      if (res.duplicate) {
        toast.success("Already in your notebook", "These quiz mistakes were already saved.");
      } else {
        toast.success(
          "Mistakes saved to notebook",
          `${pluralize(mistakes.length, "question")} saved with “quiz” and “mistakes” tags — find them in Saved.`,
        );
      }
    } catch (err) {
      toast.error("Couldn't save mistakes", errorMessage(err));
    } finally {
      setSavingMistakes(false);
    }
  }, [attempt, mistakesSaved, result, savingMistakes, toast]);

  const handleRetry = useCallback(async () => {
    if (!attempt || retrying) return;
    setRetrying(true);
    try {
      const fresh = await api.quiz.generate(toQuizPayload(attempt.config));
      router.push(`/quiz/attempt/${fresh.quiz_id}`);
    } catch (err) {
      toast.error("Couldn't generate a similar quiz", errorMessage(err));
      setRetrying(false);
    }
  }, [attempt, retrying, router, toast]);

  /* ------------------------------------------------------------ early returns */

  if (loading || (!attempt && !error)) return <ResultSkeleton />;

  if (error && !attempt) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load these results"
          description={error}
          action={
            <>
              <Button onClick={() => setReloadKey((value) => value + 1)} loading={loading}>
                Try again
              </Button>
              <Link
                href="/quiz"
                className="press inline-flex h-10 items-center gap-2 rounded-full bg-fill px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-fill-strong"
              >
                Back to quizzes
              </Link>
            </>
          }
        />
      </div>
    );
  }

  if (!attempt || !result) return <ResultSkeleton />;

  const mistakesTotal = incorrectCount;
  const filterOptions: { value: ReviewFilter; label: string }[] = [
    { value: "all", label: `All (${numbered.length})` },
    { value: "incorrect", label: `Incorrect (${incorrectCount})` },
    { value: "correct", label: `Correct (${correctCount})` },
  ];

  return (
    <div className="page-container pt-5 sm:pt-7">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/quiz"
            className="press mb-2 inline-flex items-center gap-1.5 rounded-full text-[13px] font-semibold text-accent transition-colors hover:text-accent-hover"
          >
            <ArrowLeft className="size-3.5" />
            Quizzes
          </Link>
          <h1 className="text-large-title text-primary">Quiz results</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            {attempt.completed_at ? formatDateTime(attempt.completed_at) : "Completed"}
            <span className="mx-1.5 text-faint">·</span>
            {pluralize(result.total, "question")}
            <span className="mx-1.5 text-faint">·</span>
            {DIFFICULTY_LABEL[attempt.config.difficulty]} difficulty
            <span className="mx-1.5 text-faint">·</span>
            {TYPE_SETTING_LABEL[attempt.config.question_type]}
          </p>
        </div>
        <HeaderActions className="hidden lg:flex" />
      </header>

      {/* Score hero */}
      <section
        aria-label="Score summary"
        className="relative mt-5 overflow-hidden rounded-[24px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:mt-6 sm:p-7"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-accent-soft blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 -left-16 size-64 rounded-full bg-indigo-soft blur-3xl"
        />
        <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
          <ProgressRing value={result.percentage} size={144} stroke={11} className="shrink-0">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "text-[32px] font-bold leading-none tracking-[-0.03em] tabular",
                  toneTextClass(result.percentage),
                )}
              >
                {percentText(result.percentage)}
              </span>
              <span className="mt-1.5 text-[12px] font-semibold text-muted tabular">
                {result.score}/{result.total} correct
              </span>
            </div>
          </ProgressRing>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
              <Badge
                tone={result.passed ? "success" : "warning"}
                icon={
                  result.passed ? <CheckCircle2 className="size-3.5" /> : <Target className="size-3.5" />
                }
              >
                {result.passed ? "Passed" : "Needs more practice"}
              </Badge>
              <Badge tone="gray">{pluralize(result.total, "question")}</Badge>
              <Badge tone="gray">{DIFFICULTY_LABEL[attempt.config.difficulty]}</Badge>
              <Badge tone="gray">{TYPE_SETTING_LABEL[attempt.config.question_type]}</Badge>
            </div>
            <h2 className="mt-3 text-[24px] font-bold leading-tight tracking-[-0.02em] text-primary sm:text-[28px]">
              {scoreHeadline(result.percentage)}
            </h2>
            <p className="mx-auto mt-1.5 max-w-[560px] text-[14px] leading-relaxed text-muted sm:mx-0">
              {scoreSummaryText(result.percentage, result.score, result.total)}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted sm:justify-start">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4 text-accent" />
                Time taken{" "}
                <span className="font-semibold text-primary tabular">
                  {formatDuration(result.time_taken_seconds)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="size-4 text-accent" />
                <span className="font-semibold text-primary tabular">
                  {result.score}/{result.total}
                </span>{" "}
                correct
              </span>
              {attempt.completed_at ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4 text-accent" />
                  {formatDateTime(attempt.completed_at)}
                </span>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <Button
                className="rounded-full"
                leftIcon={<RefreshCw className="size-4" />}
                loading={retrying}
                disabled={retrying || savingMistakes}
                onClick={() => void handleRetry()}
              >
                {retrying ? "Building a new quiz…" : "Try similar quiz"}
              </Button>
              <Button
                variant="secondary"
                className="rounded-full"
                leftIcon={mistakesSaved ? <Check className="size-4" /> : <BookmarkPlus className="size-4" />}
                loading={savingMistakes}
                disabled={savingMistakes || retrying || mistakesTotal === 0 || mistakesSaved}
                onClick={() => void handleSaveMistakes()}
              >
                {mistakesSaved
                  ? "Mistakes saved"
                  : mistakesTotal === 0
                    ? "No mistakes to save"
                    : `Save mistakes (${mistakesTotal})`}
              </Button>
              <Link
                href="/quiz/create"
                className="press inline-flex h-10 items-center gap-2 rounded-full bg-fill px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-fill-strong"
              >
                <Plus className="size-4" />
                New quiz
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Topic breakdown */}
      {result.topic_breakdown.length > 0 ? (
        <section
          aria-label="Topic breakdown"
          className="mt-5 rounded-[22px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5"
        >
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-[11px] bg-indigo-soft text-indigo">
              <Layers className="size-[17px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.012em] text-primary">
                Topics to review
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                Accuracy by section across your PDFs
              </p>
            </div>
          </div>
          <div className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
            {result.topic_breakdown.map((topic) => {
              const pct = topic.total > 0 ? (topic.correct / topic.total) * 100 : 0;
              return (
                <div key={topic.topic}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[13.5px] font-medium text-primary" title={topic.topic}>
                      {topic.topic}
                    </span>
                    <span className="shrink-0 text-[12.5px] font-semibold tabular text-muted">
                      <span className="text-primary">
                        {topic.correct}/{topic.total}
                      </span>{" "}
                      · {percentText(pct)}
                    </span>
                  </div>
                  <ProgressBar value={pct} tone={scoreTone(pct)} className="mt-1.5" />
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Review */}
      <section className="mt-8" aria-label="Review answers">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold leading-tight tracking-[-0.015em] text-primary sm:text-[21px]">
              Review answers
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {incorrectCount === 0
                ? "Every answer was correct — nothing to review."
                : `${pluralize(incorrectCount, "question")} to review · explanations and page citations included`}
            </p>
          </div>
          <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:shrink-0 sm:px-0">
            <SegmentedControl
              options={filterOptions}
              value={filter}
              onChange={setFilter}
              size="sm"
              ariaLabel="Filter reviewed questions"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-[22px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
            <EmptyState
              compact
              icon={filter === "incorrect" ? <Sparkles /> : <CircleAlert />}
              title={filter === "incorrect" ? "No incorrect answers — perfect!" : "No correct answers this time"}
              description={
                filter === "incorrect"
                  ? "You got every question right. Try a harder quiz or a larger question count to keep sharp."
                  : "Review the explanations below, save your mistakes, and try a similar quiz to improve."
              }
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setFilter("all")}
                >
                  Show all questions
                </Button>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(({ q, number }) => (
              <QuestionReviewCard key={q.id} number={number} question={q} />
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/quiz"
            className="press inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-[14px] font-semibold text-primary shadow-card transition-colors hover:bg-secondary dark:border dark:border-white/[0.06]"
          >
            <ArrowLeft className="size-4" />
            Back to quizzes
          </Link>
          <Link
            href="/saved"
            className="press inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-accent transition-colors hover:bg-accent-soft"
          >
            Open notebook
          </Link>
        </div>
      </section>
    </div>
  );
}

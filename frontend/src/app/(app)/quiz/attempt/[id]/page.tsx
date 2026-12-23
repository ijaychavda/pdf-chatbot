"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Send,
  Timer,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type { QuizAttemptOut, QuizQuestionKind, QuizQuestionPublic } from "@/lib/types";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Kbd, Skeleton } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/sheet";
import { Badge, ProgressBar } from "@/components/ui/status-badge";
import {
  DIFFICULTY_LABEL,
  DIFFICULTY_TONE,
  TYPE_LABEL,
  TYPE_SETTING_LABEL,
  TYPE_TONE,
  clearQuizStorage,
  formatClock,
  quizAnswersKey,
  quizDeadlineKey,
} from "@/components/quiz/quiz-ui";

function loadStoredAnswers(quizId: string, questions: QuizQuestionPublic[]): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(quizAnswersKey(quizId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const q of questions) {
      const value = record[q.id];
      if (typeof value !== "string" || !value.trim()) continue;
      if (q.question_type === "mcq") {
        if (Object.prototype.hasOwnProperty.call(q.options, value)) out[q.id] = value;
      } else if (q.question_type === "true_false") {
        if (value === "True" || value === "False") out[q.id] = value;
      } else {
        out[q.id] = value.slice(0, 280);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function shortcutsFor(type: QuizQuestionKind): string {
  if (type === "mcq") return "Shortcuts: A–D or 1–4 to select · ← → to move · Enter for next";
  if (type === "true_false") return "Shortcuts: T or F to select · ← → to move · Enter for next";
  return "Shortcuts: ← → to move · Enter for next";
}

function AttemptSkeleton() {
  return (
    <div className="page-container pt-4 sm:pt-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="h-9 w-32 rounded-full" />
      </div>
      <Skeleton className="mt-5 h-9 w-56" />
      <Skeleton className="mt-2.5 h-4 w-72 max-w-full" />
      <Skeleton className="mt-4 h-1.5 w-full rounded-full" />
      <div className="mt-4 flex flex-wrap gap-1.5">
        {Array.from({ length: 10 }).map((_, index) => (
          <Skeleton key={index} className="size-9 rounded-[12px]" />
        ))}
      </div>
      <div className="mt-4 rounded-[24px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:p-7">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-28 rounded-full" />
        </div>
        <Skeleton className="mt-5 h-6 w-full" />
        <Skeleton className="mt-2 h-6 w-2/3" />
        <div className="mt-6 space-y-2.5">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[58px] w-full rounded-[16px]" />
          ))}
        </div>
      </div>
      <div className="mt-4 flex justify-between">
        <Skeleton className="h-11 w-28 rounded-full" />
        <Skeleton className="h-11 w-24 rounded-full" />
      </div>
    </div>
  );
}

export default function QuizAttemptPage() {
  const params = useParams<{ id: string | string[] }>();
  const rawId = params?.id;
  const quizId = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");
  const router = useRouter();
  const { toast } = useToast();

  const [attempt, setAttempt] = useState<QuizAttemptOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const attemptRef = useRef<QuizAttemptOut | null>(null);
  const answersRef = useRef<Record<string, string>>({});
  const submittingRef = useRef(false);
  const submittedRef = useRef(false);
  const timeUpRef = useRef(false);

  // Keep the latest values available to timers and keyboard listeners.
  attemptRef.current = attempt;
  answersRef.current = answers;

  /* ------------------------------------------------------------ load attempt */

  useEffect(() => {
    if (!quizId) {
      setError("Missing quiz id.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    submittingRef.current = false;
    submittedRef.current = false;
    timeUpRef.current = false;
    setLoading(true);
    setError(null);
    api.quiz
      .get(quizId)
      .then((data) => {
        if (cancelled) return;
        if (data.status === "completed" || data.result) {
          router.replace(`/quiz/result/${quizId}`);
          return;
        }
        setAnswers(loadStoredAnswers(quizId, data.questions));
        setCurrentIndex(0);
        setRemaining(null);
        setAttempt(data);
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

  /* ------------------------------------------------------------ persist answers */

  useEffect(() => {
    if (!attempt || submittedRef.current) return;
    try {
      window.localStorage.setItem(quizAnswersKey(attempt.quiz_id), JSON.stringify(answers));
    } catch {
      /* storage unavailable — answers simply won't survive a reload */
    }
  }, [answers, attempt]);

  /* ------------------------------------------------------------ submit */

  const performSubmit = useCallback(
    async (auto = false) => {
      const current = attemptRef.current;
      if (!current || submittingRef.current || submittedRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);

      const payload: Record<string, string> = {};
      for (const q of current.questions) {
        const value = answersRef.current[q.id];
        if (typeof value === "string" && value.trim() !== "") payload[q.id] = value.trim();
      }

      try {
        await api.quiz.submit(current.quiz_id, payload);
        submittedRef.current = true;
        clearQuizStorage(current.quiz_id);
        router.replace(`/quiz/result/${current.quiz_id}`);
      } catch (err) {
        submittingRef.current = false;
        setSubmitting(false);
        setSubmitError(errorMessage(err));
        if (auto) {
          toast.error(
            "Couldn't submit automatically",
            "Check your connection, then press “Submit quiz” to send your answers.",
          );
        }
      }
    },
    [router, toast],
  );

  /* ------------------------------------------------------------ countdown timer */

  useEffect(() => {
    if (!attempt || !attempt.config.include_timer || attempt.status !== "in_progress") return;
    const totalSeconds = Math.max(1, attempt.estimated_time_minutes) * 60;
    const key = quizDeadlineKey(attempt.quiz_id);
    let deadline = 0;
    try {
      const stored = Number(window.localStorage.getItem(key));
      if (Number.isFinite(stored) && stored > 0) {
        deadline = stored;
      } else {
        deadline = Date.now() + totalSeconds * 1000;
        window.localStorage.setItem(key, String(deadline));
      }
    } catch {
      deadline = Date.now() + totalSeconds * 1000;
    }

    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(next);
      if (next <= 0 && !timeUpRef.current) {
        timeUpRef.current = true;
        setConfirmOpen(false);
        toast.warning("Time's up!", "Submitting your answers automatically…");
        void performSubmit(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [attempt, performSubmit, toast]);

  /* ------------------------------------------------------------ derived values */

  const total = attempt?.questions.length ?? 0;
  const question = attempt && total > 0 ? (attempt.questions[currentIndex] ?? null) : null;
  const isLast = total > 0 && currentIndex >= total - 1;

  const answeredCount = useMemo(() => {
    if (!attempt) return 0;
    return attempt.questions.filter((q) => {
      const value = answers[q.id];
      return typeof value === "string" && value.trim() !== "";
    }).length;
  }, [attempt, answers]);
  const unansweredCount = Math.max(0, total - answeredCount);

  /* ------------------------------------------------------------ actions */

  const selectAnswer = useCallback((questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }, []);

  const goPrev = useCallback(() => {
    setCurrentIndex((index) => Math.max(0, index - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((index) => Math.min(Math.max(0, total - 1), index + 1));
  }, [total]);

  const requestSubmit = useCallback(() => {
    if (submittingRef.current || submittedRef.current) return;
    setConfirmOpen(true);
  }, []);

  /* ------------------------------------------------------------ keyboard shortcuts */

  useEffect(() => {
    if (!attempt || !question) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (confirmOpen || submittingRef.current) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() ?? "";
      const typing = tag === "input" || tag === "textarea" || tag === "select" || Boolean(target?.isContentEditable);
      if (typing) return; // let the input handle Enter and text keys

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
        return;
      }
      if (event.key === "Enter") {
        // Leave Enter to activate focused buttons/links natively.
        if (tag === "button" || tag === "a" || tag === "summary") return;
        event.preventDefault();
        if (isLast) requestSubmit();
        else goNext();
        return;
      }

      const key = event.key.toUpperCase();
      if (question.question_type === "mcq") {
        const labels = Object.keys(question.options);
        let label: string | null = null;
        if (key.length === 1 && labels.includes(key)) {
          label = key;
        } else if (/^[1-9]$/.test(key)) {
          const idx = Number(key) - 1;
          if (idx < labels.length) label = labels[idx];
        }
        if (label) {
          event.preventDefault();
          selectAnswer(question.id, label);
        }
      } else if (question.question_type === "true_false") {
        if (key === "T") {
          event.preventDefault();
          selectAnswer(question.id, "True");
        } else if (key === "F") {
          event.preventDefault();
          selectAnswer(question.id, "False");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [attempt, question, confirmOpen, isLast, currentIndex, goPrev, goNext, requestSubmit, selectAnswer]);

  /* ------------------------------------------------------------ early returns */

  if (loading || (!attempt && !error)) return <AttemptSkeleton />;

  if (error && !attempt) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="We couldn't load this quiz"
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

  if (!attempt || !question) {
    return (
      <div className="page-container pt-10">
        <EmptyState
          icon={<CircleAlert />}
          title="This quiz has no questions"
          description="Generate a new quiz from your PDFs to get started."
          action={
            <Link
              href="/quiz/create"
              className="press inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover"
            >
              Create a quiz
            </Link>
          }
        />
      </div>
    );
  }

  /* ------------------------------------------------------------ render */

  const selected = answers[question.id] ?? "";
  const hasAnswer = selected.trim() !== "";
  const showTimer = attempt.config.include_timer && remaining !== null;
  const timerTone =
    remaining !== null && remaining <= 60
      ? "bg-danger-soft text-danger"
      : remaining !== null && remaining <= 180
        ? "bg-warning-soft text-warning"
        : "bg-surface text-primary shadow-card dark:border dark:border-white/[0.06]";

  return (
    <div className="page-container pt-4 sm:pt-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/quiz"
          className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-primary shadow-card transition-colors hover:bg-secondary dark:border dark:border-white/[0.06]"
        >
          <ArrowLeft className="size-3.5" />
          Quizzes
        </Link>
        <div className="flex items-center gap-2">
          {showTimer && remaining !== null ? (
            <span
              role="timer"
              aria-label={`Time remaining: ${formatClock(remaining)}`}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold tabular",
                timerTone,
              )}
            >
              <Timer className="size-4" />
              {formatClock(remaining)}
            </span>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-full"
            leftIcon={<Send className="size-3.5" />}
            loading={submitting}
            disabled={submitting}
            onClick={requestSubmit}
          >
            Submit quiz
          </Button>
        </div>
      </div>

      {/* Title + progress */}
      <header className="mt-4 flex flex-wrap items-end justify-between gap-3 sm:mt-5">
        <div className="min-w-0">
          <h1 className="text-large-title text-primary">Practice quiz</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            {pluralize(total, "question")}
            <span className="mx-1.5 text-faint">·</span>
            {DIFFICULTY_LABEL[attempt.config.difficulty]} difficulty
            <span className="mx-1.5 text-faint">·</span>
            {TYPE_SETTING_LABEL[attempt.config.question_type]}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[13px] font-semibold text-primary tabular">
            Question {currentIndex + 1} of {total}
          </p>
          <p className="mt-0.5 text-[12px] text-muted tabular">
            {answeredCount} answered
            {unansweredCount > 0 ? ` · ${unansweredCount} left` : " · all done"}
          </p>
        </div>
      </header>
      <ProgressBar value={total > 0 ? (answeredCount / total) * 100 : 0} className="mt-3" />

      {submitError ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-danger/20 bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger"
        >
          <span className="flex min-w-0 items-start gap-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0">Couldn&apos;t submit: {submitError}</span>
          </span>
          <button
            type="button"
            onClick={() => void performSubmit(false)}
            disabled={submitting}
            className="press inline-flex h-8 shrink-0 items-center rounded-full bg-danger px-3.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Try again
          </button>
        </div>
      ) : null}

      {/* Question navigator */}
      <nav aria-label="Jump to question" className="mt-4 flex flex-wrap items-center gap-1.5">
        {attempt.questions.map((q, index) => {
          const isCurrent = index === currentIndex;
          const isAnswered = (answers[q.id] ?? "").trim() !== "";
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setCurrentIndex(index)}
              aria-label={`Question ${index + 1}${isAnswered ? ", answered" : ", unanswered"}`}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "press grid size-9 place-items-center rounded-[12px] text-[13px] font-bold tabular transition-colors",
                isCurrent
                  ? "bg-accent text-on-accent shadow-sm ring-2 ring-accent/30 ring-offset-2 ring-offset-canvas"
                  : isAnswered
                    ? "bg-accent-soft text-accent hover:brightness-95"
                    : "bg-surface text-muted shadow-card hover:bg-secondary dark:border dark:border-white/[0.06]",
              )}
            >
              {index + 1}
            </button>
          );
        })}
      </nav>

      {/* Question card */}
      <div className="mt-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={question.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            aria-label={`Question ${currentIndex + 1}`}
            className="rounded-[24px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:p-7"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">Question {currentIndex + 1}</Badge>
              <Badge tone={TYPE_TONE[question.question_type]}>{TYPE_LABEL[question.question_type]}</Badge>
              <Badge tone={DIFFICULTY_TONE[question.difficulty]}>
                {DIFFICULTY_LABEL[question.difficulty]}
              </Badge>
              {hasAnswer ? (
                <span className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-success">
                  <CheckCircle2 className="size-3.5" />
                  Answered
                </span>
              ) : null}
            </div>

            <h2 className="mt-4 text-[19px] font-semibold leading-snug tracking-[-0.015em] text-primary sm:text-[22px]">
              {question.question}
            </h2>

            {question.question_type === "mcq" ? (
              <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Answer options">
                {Object.entries(question.options).map(([label, text]) => {
                  const active = selected === label;
                  return (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={(event) => {
                        selectAnswer(question.id, label);
                        if (event.detail > 0) event.currentTarget.blur();
                      }}
                      className={cn(
                        "press group flex w-full items-center gap-3 rounded-[16px] border px-4 py-3.5 text-left transition-colors",
                        active
                          ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]"
                          : "border-separator bg-secondary/50 hover:border-accent/40 hover:bg-secondary",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold transition-colors",
                          active
                            ? "bg-accent text-on-accent"
                            : "bg-fill text-muted group-hover:bg-fill-strong group-hover:text-primary",
                        )}
                      >
                        {label}
                      </span>
                      <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-primary">{text}</span>
                      {active ? (
                        <Check className="size-[18px] shrink-0 text-accent" strokeWidth={2.6} />
                      ) : (
                        <Kbd className="hidden shrink-0 sm:inline-flex">{label}</Kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : question.question_type === "true_false" ? (
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Answer options">
                {(["True", "False"] as const).map((value) => {
                  const active = selected === value;
                  const Icon = value === "True" ? Check : X;
                  const key = value === "True" ? "T" : "F";
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={(event) => {
                        selectAnswer(question.id, value);
                        if (event.detail > 0) event.currentTarget.blur();
                      }}
                      className={cn(
                        "press flex items-center justify-center gap-2.5 rounded-[16px] border px-5 py-4 text-[15.5px] font-semibold transition-colors",
                        active
                          ? "border-accent bg-accent-soft text-accent shadow-[0_0_0_3px_var(--accent-soft)]"
                          : "border-separator bg-secondary/50 text-primary hover:border-accent/40 hover:bg-secondary",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-full transition-colors",
                          active
                            ? "bg-accent text-on-accent"
                            : value === "True"
                              ? "bg-success-soft text-success"
                              : "bg-danger-soft text-danger",
                        )}
                      >
                        <Icon className="size-4" strokeWidth={2.8} />
                      </span>
                      {value}
                      <Kbd className="ml-1 hidden sm:inline-flex">{key}</Kbd>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5">
                <label
                  htmlFor={`quiz-answer-${question.id}`}
                  className="mb-2 block text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint"
                >
                  Your answer
                </label>
                <input
                  id={`quiz-answer-${question.id}`}
                  type="text"
                  value={selected}
                  onChange={(event) => selectAnswer(question.id, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (isLast) requestSubmit();
                      else goNext();
                    }
                  }}
                  placeholder="Type a short answer…"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  maxLength={280}
                  className="input-base h-12"
                />
                <p className="mt-2 text-[12px] leading-snug text-faint">
                  A short phrase is enough — key terms from the PDF are matched automatically. Press Enter to continue.
                </p>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      {/* Footer navigation */}
      <div className="mt-4 flex items-center justify-between gap-2.5">
        <Button
          variant="secondary"
          className="h-11 rounded-full px-5"
          leftIcon={<ArrowLeft className="size-4" />}
          onClick={goPrev}
          disabled={currentIndex === 0 || submitting}
        >
          Previous
        </Button>
        {isLast ? (
          <Button
            className="h-11 rounded-full px-6"
            leftIcon={<Send className="size-4" />}
            onClick={requestSubmit}
            loading={submitting}
            disabled={submitting}
          >
            {submitting ? "Submitting…" : "Finish & submit"}
          </Button>
        ) : (
          <Button
            className="h-11 rounded-full px-6"
            rightIcon={<ArrowRight className="size-4" />}
            onClick={goNext}
            disabled={submitting}
          >
            Next
          </Button>
        )}
      </div>
      <p className="mt-3 hidden text-center text-[12px] text-faint sm:block">
        {shortcutsFor(question.question_type)}
      </p>

      {/* Submit confirmation */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => {
          if (!submittingRef.current) setConfirmOpen(false);
        }}
        title={
          unansweredCount > 0
            ? pluralize(unansweredCount, "unanswered question")
            : "Submit your quiz?"
        }
        description={
          unansweredCount > 0
            ? `You still have ${unansweredCount} of ${pluralize(total, "question")} unanswered. Unanswered questions count as incorrect, and you can't change answers after submitting.`
            : "You've answered every question. You won't be able to change your answers after submitting."
        }
        confirmLabel="Submit quiz"
        cancelLabel={unansweredCount > 0 ? "Keep working" : "Review answers"}
        confirmDisabled={submitting}
        onConfirm={async () => {
          await performSubmit(false);
          setConfirmOpen(false);
        }}
      />
    </div>
  );
}

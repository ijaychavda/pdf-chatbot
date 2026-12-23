"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  ListChecks,
  PencilLine,
  Sparkles,
  Target,
  Timer,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, errorMessage, pluralize } from "@/lib/format";
import type {
  DocumentOut,
  QuizConfig,
  QuizDifficultySetting,
  QuizQuestionTypeSetting,
} from "@/lib/types";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toggle } from "@/components/ui/toggle";
import { Badge } from "@/components/ui/status-badge";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import {
  DIFFICULTY_LABEL,
  QUESTION_COUNT_OPTIONS,
  TYPE_SETTING_LABEL,
  formatDuration,
} from "@/components/quiz/quiz-ui";

const DIFFICULTY_OPTIONS: { value: QuizDifficultySetting; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "mixed", label: "Mixed" },
];

const TYPE_OPTIONS: {
  value: QuizQuestionTypeSetting;
  label: string;
  hint: string;
  icon: ReactNode;
}[] = [
  {
    value: "mixed",
    label: "Mixed",
    hint: "Exam-style mix of all three",
    icon: <Sparkles className="size-[17px]" />,
  },
  {
    value: "mcq",
    label: "Multiple choice",
    hint: "Four options per question",
    icon: <ListChecks className="size-[17px]" />,
  },
  {
    value: "true_false",
    label: "True / False",
    hint: "Judge each statement",
    icon: <CheckCircle2 className="size-[17px]" />,
  },
  {
    value: "short_answer",
    label: "Short answer",
    hint: "Type a brief answer",
    icon: <PencilLine className="size-[17px]" />,
  },
];

function displayDocTitle(doc: DocumentOut): string {
  const title = (doc.title || "").trim();
  if (title && title.toLowerCase() !== "(anonymous)") return title;
  return (doc.original_name || title || "Document").trim();
}

function FieldLabel({
  icon,
  label,
  hint,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
}) {
  return (
    <div className="mb-2.5 flex items-start gap-2">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-[8px] bg-fill text-muted [&>svg]:size-3.5">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[13.5px] font-semibold leading-snug text-primary">{label}</p>
        {hint ? <p className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-right text-[13px] font-semibold text-primary">{value}</span>
    </div>
  );
}

export default function QuizCreatePage() {
  const router = useRouter();

  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [docsReloadKey, setDocsReloadKey] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<QuizDifficultySetting>("mixed");
  const [questionType, setQuestionType] = useState<QuizQuestionTypeSetting>("mixed");
  const [includeTimer, setIncludeTimer] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDocsLoading(true);
    (async () => {
      try {
        const res = await api.documents.list({ status: "ready", limit: 100 });
        if (cancelled) return;
        const ready = res.items.filter((doc) => doc.status === "ready");
        setDocs(ready);
        setSelected(new Set(ready.filter((doc) => (doc.chunk_count ?? 0) > 0).map((doc) => doc.id)));
        setDocsError(null);
      } catch (err) {
        if (!cancelled) setDocsError(errorMessage(err));
      } finally {
        if (!cancelled) setDocsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [docsReloadKey]);

  const usableDocs = useMemo(() => docs.filter((doc) => (doc.chunk_count ?? 0) > 0), [docs]);
  const selectedDocs = useMemo(() => usableDocs.filter((doc) => selected.has(doc.id)), [usableDocs, selected]);
  const allSelected = usableDocs.length > 0 && selectedDocs.length === usableDocs.length;
  const selectedCount = selectedDocs.length;

  const toggleDoc = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setGenError(null);
  }, []);

  const selectAll = useCallback(() => {
    setSelected(new Set(usableDocs.map((doc) => doc.id)));
    setGenError(null);
  }, [usableDocs]);

  const clearAll = useCallback(() => {
    setSelected(new Set());
  }, []);

  const handleGenerate = useCallback(async () => {
    if (generating) return;
    if (selectedCount === 0) {
      setGenError("Select at least one PDF to generate a quiz from.");
      return;
    }
    const payload: QuizConfig = {
      question_count: questionCount,
      difficulty,
      question_type: questionType,
      include_timer: includeTimer,
      source_scope: selectedCount === 1 ? "single_pdf" : "all_pdfs",
      selected_pdf_ids: allSelected ? [] : selectedDocs.map((doc) => doc.id),
      collection_id: null,
    };
    setGenerating(true);
    setGenError(null);
    try {
      const attempt = await api.quiz.generate(payload);
      router.push(`/quiz/attempt/${attempt.quiz_id}`);
    } catch (err) {
      setGenError(errorMessage(err));
      setGenerating(false);
    }
  }, [
    allSelected,
    difficulty,
    generating,
    includeTimer,
    questionCount,
    questionType,
    router,
    selectedCount,
    selectedDocs,
  ]);

  const timerMinutes = questionCount;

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
          <h1 className="text-large-title text-primary">Create a quiz</h1>
          <p className="mt-1.5 text-[13.5px] text-muted sm:text-[14px]">
            Pick your PDFs and format
            <span className="mx-1.5 text-faint">·</span>
            Questions are grounded in the document text with page citations
          </p>
        </div>
        <HeaderActions className="hidden lg:flex" />
      </header>

      <div className="mt-5 grid gap-5 sm:mt-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Main column */}
        <div className="space-y-5">
          {/* Source PDFs */}
          <section
            aria-label="Source PDFs"
            className="rounded-[22px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent-soft text-accent">
                  <Layers className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.012em] text-primary">
                    Source PDFs
                  </h2>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                    Every question is drawn only from the PDFs you select here.
                  </p>
                </div>
              </div>
              {!docsLoading && !docsError && usableDocs.length > 1 ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAll}
                    disabled={allSelected}
                    className="press inline-flex h-8 items-center rounded-full bg-fill px-3 text-[12.5px] font-semibold text-primary transition-colors hover:bg-fill-strong disabled:opacity-40"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    disabled={selectedCount === 0}
                    className="press inline-flex h-8 items-center rounded-full px-3 text-[12.5px] font-semibold text-muted transition-colors hover:bg-fill hover:text-primary disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              ) : null}
            </div>

            <div className="mt-4">
              {docsLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-[62px] w-full rounded-[16px]" />
                  ))}
                </div>
              ) : docsError ? (
                <div className="space-y-3">
                  <InlineError message={docsError} />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDocsReloadKey((value) => value + 1)}
                  >
                    Try again
                  </Button>
                </div>
              ) : docs.length === 0 ? (
                <EmptyState
                  compact
                  icon={<FileText />}
                  title="No ready PDFs yet"
                  description="Upload a PDF and wait for indexing to finish. Once it's ready, come back here to build a quiz from it."
                  action={
                    <Link
                      href="/library"
                      className="press inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-hover"
                    >
                      <Upload className="size-4" />
                      Go to Library
                    </Link>
                  }
                />
              ) : (
                <>
                  <ul className="space-y-2" role="group" aria-label="Ready PDFs">
                    {docs.map((doc) => {
                      const usable = (doc.chunk_count ?? 0) > 0;
                      const isSelected = usable && selected.has(doc.id);
                      const title = displayDocTitle(doc);
                      return (
                        <li key={doc.id}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            disabled={!usable}
                            onClick={() => toggleDoc(doc.id)}
                            className={cn(
                              "press flex w-full items-center gap-3 rounded-[16px] border px-3.5 py-3 text-left transition-colors",
                              !usable
                                ? "cursor-not-allowed border-separator bg-secondary/40 opacity-70"
                                : isSelected
                                  ? "border-accent/50 bg-accent-soft/70"
                                  : "border-separator bg-secondary/50 hover:border-accent/40 hover:bg-secondary",
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "grid size-[22px] shrink-0 place-items-center rounded-full border-2 transition-colors",
                                isSelected
                                  ? "border-accent bg-accent text-on-accent"
                                  : "border-separator-strong text-transparent",
                              )}
                            >
                              <Check className="size-3.5" strokeWidth={3} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14.5px] font-semibold leading-snug text-primary">
                                {title}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-muted">
                                <span>{pluralize(doc.page_count ?? 0, "page")}</span>
                                <span aria-hidden className="text-faint">
                                  ·
                                </span>
                                <span>{pluralize(doc.chunk_count ?? 0, "indexed chunk")}</span>
                                {!usable ? (
                                  <>
                                    <span aria-hidden className="text-faint">
                                      ·
                                    </span>
                                    <Badge tone="warning">No indexed text</Badge>
                                  </>
                                ) : null}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 px-1 text-[12px] text-faint">
                    {selectedCount === 0
                      ? "Select at least one PDF to continue."
                      : `${selectedCount} of ${pluralize(usableDocs.length, "PDF")} selected`}
                    {docs.length > usableDocs.length
                      ? ` · ${docs.length - usableDocs.length} without indexed text can't be used`
                      : ""}
                  </p>
                </>
              )}
            </div>
          </section>

          {/* Format */}
          <section
            aria-label="Quiz format"
            className="rounded-[22px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-indigo-soft text-indigo">
                <ListChecks className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.012em] text-primary">
                  Quiz format
                </h2>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                  Tune the length, difficulty and question types for your revision session.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-6">
              {/* Question count */}
              <div>
                <FieldLabel
                  icon={<ListChecks />}
                  label="Number of questions"
                  hint="Pick how many questions you want to practice."
                />
                <SegmentedControl
                  options={QUESTION_COUNT_OPTIONS.map((count) => ({ value: String(count), label: String(count) }))}
                  value={String(questionCount)}
                  onChange={(value) => setQuestionCount(Number(value))}
                  size="lg"
                  fullWidth
                  ariaLabel="Number of questions"
                />
              </div>

              {/* Difficulty */}
              <div>
                <FieldLabel
                  icon={<Target />}
                  label="Difficulty"
                  hint="Mixed blends easy recall with harder application questions."
                />
                <SegmentedControl
                  options={DIFFICULTY_OPTIONS}
                  value={difficulty}
                  onChange={setDifficulty}
                  size="lg"
                  fullWidth
                  ariaLabel="Difficulty"
                />
              </div>

              {/* Question types */}
              <div>
                <FieldLabel
                  icon={<Sparkles />}
                  label="Question types"
                  hint="Mixed follows an exam-style split: about 50% MCQ, 25% true/false and 25% short answer."
                />
                <div role="radiogroup" aria-label="Question types" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {TYPE_OPTIONS.map((option) => {
                    const active = option.value === questionType;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setQuestionType(option.value)}
                        className={cn(
                          "press flex flex-col items-start gap-1.5 rounded-[16px] border p-3 text-left transition-colors",
                          active
                            ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]"
                            : "border-separator bg-secondary/50 hover:border-accent/40 hover:bg-secondary",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-8 place-items-center rounded-[10px] transition-colors",
                            active ? "bg-accent text-on-accent" : "bg-fill text-muted",
                          )}
                        >
                          {option.icon}
                        </span>
                        <span
                          className={cn(
                            "block text-[13.5px] font-semibold leading-tight",
                            active ? "text-accent" : "text-primary",
                          )}
                        >
                          {option.label}
                        </span>
                        <span className="block text-[11.5px] leading-snug text-muted">{option.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timer */}
              <div className="flex items-center justify-between gap-4 rounded-[16px] border border-separator bg-secondary/50 px-4 py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-warning-soft text-warning">
                    <Timer className="size-[17px]" />
                  </span>
                  <div className="min-w-0">
                    <label
                      htmlFor="quiz-timer-toggle"
                      className="block text-[14px] font-semibold leading-snug text-primary"
                    >
                      Countdown timer
                    </label>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted">
                      {includeTimer
                        ? `You'll get ${pluralize(timerMinutes, "minute")} (1 per question). The quiz auto-submits when time runs out.`
                        : "Leave off for a relaxed, untimed practice run."}
                    </p>
                  </div>
                </div>
                <Toggle
                  id="quiz-timer-toggle"
                  checked={includeTimer}
                  onChange={setIncludeTimer}
                  label="Include countdown timer"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Summary sidebar */}
        <aside className="lg:sticky lg:top-6">
          <section
            aria-label="Quiz summary"
            className="rounded-[22px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06] sm:p-5"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-[11px] bg-gradient-to-br from-accent to-indigo text-white">
                <Sparkles className="size-[17px]" />
              </span>
              <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.012em] text-primary">
                Quiz summary
              </h2>
            </div>

            <div className="mt-3 divide-y divide-separator">
              <SummaryRow label="Questions" value={`${questionCount}`} />
              <SummaryRow label="Difficulty" value={DIFFICULTY_LABEL[difficulty]} />
              <SummaryRow label="Format" value={TYPE_SETTING_LABEL[questionType]} />
              <SummaryRow
                label="Time"
                value={
                  includeTimer ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3.5 text-warning" />
                      {formatDuration(timerMinutes * 60)} timer
                    </span>
                  ) : (
                    "Untimed"
                  )
                }
              />
              <SummaryRow
                label="Sources"
                value={
                  selectedCount === 0
                    ? "None selected"
                    : `${selectedCount} of ${pluralize(usableDocs.length, "PDF")}`
                }
              />
            </div>

            {questionType === "mixed" ? (
              <p className="mt-3 rounded-[12px] bg-fill/60 px-3 py-2 text-[12px] leading-relaxed text-muted">
                <span className="font-semibold text-primary">Mixed format:</span> roughly half multiple choice, a
                quarter true/false and a quarter short answer — close to a real exam paper.
              </p>
            ) : null}

            {selectedCount > 0 ? (
              <div className="mt-3">
                <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">
                  Selected PDFs
                </p>
                <ul className="space-y-1.5">
                  {selectedDocs.slice(0, 4).map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center gap-2 rounded-[10px] bg-fill/60 px-2.5 py-1.5 text-[12.5px] text-primary"
                    >
                      <FileText className="size-3.5 shrink-0 text-accent" />
                      <span className="min-w-0 flex-1 truncate" title={displayDocTitle(doc)}>
                        {displayDocTitle(doc)}
                      </span>
                    </li>
                  ))}
                </ul>
                {selectedCount > 4 ? (
                  <p className="mt-1.5 px-1 text-[12px] text-faint">+{selectedCount - 4} more selected</p>
                ) : null}
              </div>
            ) : null}

            {genError ? <InlineError message={genError} className="mt-4" /> : null}

            <Button
              className="mt-4 h-12 rounded-[14px] text-[15px]"
              size="lg"
              fullWidth
              loading={generating}
              disabled={generating || selectedCount === 0 || usableDocs.length === 0}
              leftIcon={<Sparkles className="size-4" />}
              rightIcon={<ArrowRight className="size-4" />}
              onClick={() => void handleGenerate()}
            >
              {generating ? "Building your quiz…" : "Generate quiz"}
            </Button>
            <p className="mt-2.5 text-center text-[11.5px] leading-relaxed text-faint">
              Runs locally on your indexed PDFs — no API key needed. Answers are graded on the server and explained
              with page citations.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

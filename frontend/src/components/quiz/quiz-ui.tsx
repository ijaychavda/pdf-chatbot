import type { BadgeTone } from "@/components/ui/status-badge";
import type {
  QuizConfig,
  QuizDifficulty,
  QuizDifficultySetting,
  QuizQuestionKind,
  QuizQuestionTypeSetting,
  QuizResult,
  QuizSourceScope,
} from "@/lib/types";

/* ------------------------------------------------------------------ labels & tones */

export const TYPE_LABEL: Record<QuizQuestionKind, string> = {
  mcq: "Multiple choice",
  true_false: "True / False",
  short_answer: "Short answer",
};

export const TYPE_SHORT_LABEL: Record<QuizQuestionKind, string> = {
  mcq: "MCQ",
  true_false: "True / False",
  short_answer: "Short answer",
};

export const TYPE_TONE: Record<QuizQuestionKind, BadgeTone> = {
  mcq: "accent",
  true_false: "indigo",
  short_answer: "warning",
};

export const DIFFICULTY_LABEL: Record<QuizDifficultySetting, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
  mixed: "Mixed",
};

export const DIFFICULTY_TONE: Record<QuizDifficulty, BadgeTone> = {
  easy: "success",
  medium: "warning",
  hard: "danger",
};

export const TYPE_SETTING_LABEL: Record<QuizQuestionTypeSetting, string> = {
  mcq: "Multiple choice",
  true_false: "True / False",
  short_answer: "Short answer",
  mixed: "Mixed",
};

export const SOURCE_SCOPE_LABEL: Record<QuizSourceScope, string> = {
  single_pdf: "Single PDF",
  all_pdfs: "All PDFs",
  collection: "Collection",
};

export const QUESTION_COUNT_OPTIONS = [5, 10, 15, 20, 30] as const;

/* ------------------------------------------------------------------ formatting */

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

/** Countdown display: 04:59, or 1:04:59 for long timers. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function percentText(percentage: number): string {
  const rounded = Math.round(Number.isFinite(percentage) ? percentage : 0);
  return `${rounded}%`;
}

export function scoreTone(percentage: number): "success" | "warning" | "danger" {
  if (percentage >= 70) return "success";
  if (percentage >= 50) return "warning";
  return "danger";
}

export function scoreHeadline(percentage: number): string {
  if (percentage >= 90) return "Outstanding work!";
  if (percentage >= 70) return "Well done — you passed!";
  if (percentage >= 50) return "Good effort — almost there";
  return "Keep practicing — you've got this";
}

export function scoreSummaryText(percentage: number, score: number, total: number): string {
  if (percentage >= 90) return `You answered ${score} of ${total} correctly. You clearly know this material well.`;
  if (percentage >= 70) return `You answered ${score} of ${total} correctly. Review the explanations below to lock in the rest.`;
  if (percentage >= 50)
    return `You answered ${score} of ${total} correctly. Save your mistakes and try a similar quiz to improve.`;
  return `You answered ${score} of ${total} correctly. Focus on the explanations below, save your mistakes, and try again.`;
}

/* ------------------------------------------------------------------ quiz payloads / storage */

/** Strip a stored attempt config down to the fields the generate endpoint accepts. */
export function toQuizPayload(config: QuizConfig): QuizConfig {
  return {
    question_count: config.question_count,
    difficulty: config.difficulty,
    question_type: config.question_type,
    include_timer: config.include_timer,
    source_scope: config.source_scope,
    selected_pdf_ids: Array.isArray(config.selected_pdf_ids) ? config.selected_pdf_ids : [],
    collection_id: config.collection_id ?? null,
  };
}

export function quizDeadlineKey(quizId: string): string {
  return `pdfchat:quiz-deadline:${quizId}`;
}

export function quizAnswersKey(quizId: string): string {
  return `pdfchat:quiz-answers:${quizId}`;
}

export function clearQuizStorage(quizId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(quizDeadlineKey(quizId));
    window.localStorage.removeItem(quizAnswersKey(quizId));
  } catch {
    /* storage may be unavailable (private mode) — nothing to clean up */
  }
}

/* ------------------------------------------------------------------ answer helpers */

/** Extract the option key ("A", "B", …) from a graded display string like "B. 30 days". */
export function optionLabelFromDisplay(
  display: string | null | undefined,
  options: Record<string, string>,
): string | null {
  if (!display) return null;
  const trimmed = display.trim();
  const match = trimmed.match(/^([A-Z])\.\s/);
  if (match && Object.prototype.hasOwnProperty.call(options, match[1])) return match[1];
  const first = trimmed.slice(0, 1).toUpperCase();
  if (Object.prototype.hasOwnProperty.call(options, first)) return first;
  return null;
}

/* ------------------------------------------------------------------ mistakes notebook */

/** Build a markdown note from the questions the user got wrong. */
export function buildMistakesMarkdown(result: QuizResult): string {
  const mistakes = result.questions_details.filter((q) => !q.is_correct);
  const lines: string[] = [];
  lines.push(`# Quiz mistakes — ${result.score}/${result.total} correct (${percentText(result.percentage)})`);
  lines.push("");
  lines.push(
    `_${mistakes.length} ${mistakes.length === 1 ? "question" : "questions"} to review · time taken ${formatDuration(
      result.time_taken_seconds,
    )}_`,
  );
  lines.push("");

  if (mistakes.length === 0) {
    lines.push("Perfect score — no mistakes to review. 🎉");
    lines.push("");
    return lines.join("\n");
  }

  mistakes.forEach((q, index) => {
    lines.push(`## ${index + 1}. ${TYPE_LABEL[q.question_type]} · ${DIFFICULTY_LABEL[q.difficulty]}`, "");
    lines.push(`**Question:** ${q.question}`, "");

    if (q.question_type === "mcq" && Object.keys(q.options).length > 0) {
      const correctLabel = optionLabelFromDisplay(q.correct_answer, q.options);
      Object.entries(q.options).forEach(([label, text]) => {
        const marker = label === correctLabel ? " ✅" : "";
        lines.push(`- **${label}.** ${text}${marker}`);
      });
      lines.push("");
    }

    lines.push(`- **Your answer:** ${q.selected_answer ? q.selected_answer : "_Not answered_"}`, "");
    lines.push(`- **Correct answer:** ${q.correct_answer}`, "");

    if (q.explanation) {
      lines.push(`**Explanation:** ${q.explanation}`, "");
    }

    const sourceBits: string[] = [];
    if (q.source_document) sourceBits.push(q.source_document);
    if (q.source_page) sourceBits.push(`page ${q.source_page}`);
    if (q.source_section) sourceBits.push(q.source_section);
    if (sourceBits.length > 0) {
      lines.push(`_Source: ${sourceBits.join(" · ")}_`, "");
    }
  });

  return `${lines.join("\n").trimEnd()}\n`;
}

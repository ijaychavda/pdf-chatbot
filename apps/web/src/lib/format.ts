export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function formatBytes(bytes: number | null | undefined, decimals = 1): string {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return "0 KB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const size = value / 1024 ** exp;
  const digits = exp === 0 ? 0 : size >= 100 ? 0 : decimals;
  return `${size.toFixed(digits)} ${units[exp]}`;
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatRelative(value: string | null | undefined, now: Date = new Date()): string {
  const date = parseDate(value);
  if (!date) return "";
  const diff = now.getTime() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < 0) {
    // Slightly in the future (clock skew) — treat as just now.
    if (diff > -5 * minute) return "Just now";
  }
  if (diff < minute) return "Just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day && isSameDay(date, now)) return `${Math.floor(diff / hour)}h ago`;
  if (isSameDay(date, addDays(now, -1))) return `Yesterday`;
  if (diff < 7 * day) return `${Math.max(2, Math.floor(diff / day))}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export function formatTime(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }) + " · " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function formatLongDate(date: Date = new Date()): string {
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function firstName(fullName: string): string {
  return (fullName || "").trim().split(/\s+/)[0] || "there";
}

export function initials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export type DateBucketKey = "pinned" | "today" | "yesterday" | "last7" | "older";

export const DATE_BUCKET_LABELS: Record<DateBucketKey, string> = {
  pinned: "Pinned",
  today: "Today",
  yesterday: "Yesterday",
  last7: "Last 7 Days",
  older: "Older",
};

export function dateBucket(value: string | null | undefined, now: Date = new Date()): Exclude<DateBucketKey, "pinned"> {
  const date = parseDate(value) ?? now;
  if (isSameDay(date, now)) return "today";
  if (isSameDay(date, addDays(now, -1))) return "yesterday";
  const weekAgo = startOfDay(addDays(now, -7));
  if (startOfDay(date) >= weekAgo) return "last7";
  return "older";
}

export interface Bucketed<T> {
  key: DateBucketKey;
  label: string;
  items: T[];
}

export function groupByDate<T extends { is_pinned?: boolean }>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
  opts: { pinned?: boolean; now?: Date } = {},
): Bucketed<T>[] {
  const now = opts.now ?? new Date();
  const buckets: Record<DateBucketKey, T[]> = { pinned: [], today: [], yesterday: [], last7: [], older: [] };
  for (const item of items) {
    if (opts.pinned && item.is_pinned) {
      buckets.pinned.push(item);
    } else {
      buckets[dateBucket(getDate(item), now)].push(item);
    }
  }
  const order: DateBucketKey[] = opts.pinned
    ? ["pinned", "today", "yesterday", "last7", "older"]
    : ["today", "yesterday", "last7", "older"];
  return order
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({ key, label: DATE_BUCKET_LABELS[key], items: buckets[key] }));
}

export function stripMarkdown(markdown: string): string {
  return (markdown || "")
    .replace(/```[\s\S]*?```/g, " [code] ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(text: string, limit: number): string {
  const clean = (text || "").trim();
  if (clean.length <= limit) return clean;
  return clean.slice(0, limit - 1).trimEnd() + "…";
}

export function hostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural || singular + "s"}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong. Please try again.";
}

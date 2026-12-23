const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test((value || "").trim());
}

/** Only allow same-origin relative redirect targets. */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/^\/?(login|signup|forgot-password|reset-password)(\/|\?|$)/i.test(trimmed)) return fallback;
  return trimmed;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** Tailwind background class for the meter segments. */
  barClass: string;
  textClass: string;
  checks: { label: string; met: boolean }[];
}

export function passwordStrength(password: string): PasswordStrength {
  const value = password || "";
  const checks = [
    { label: "At least 8 characters", met: value.length >= 8 },
    { label: "Upper & lowercase letters", met: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { label: "At least one number", met: /\d/.test(value) },
    { label: "A symbol for extra strength", met: /[^A-Za-z0-9]/.test(value) },
  ];
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) && value.length >= 10) score += 1;
  if (value.length === 0) score = 0;
  else if (score === 0) score = 1;
  const clamped = Math.min(4, Math.max(0, score)) as 0 | 1 | 2 | 3 | 4;
  const meta: Record<number, { label: string; barClass: string; textClass: string }> = {
    0: { label: "Enter a password", barClass: "bg-fill-strong", textClass: "text-faint" },
    1: { label: "Weak", barClass: "bg-danger", textClass: "text-danger" },
    2: { label: "Fair", barClass: "bg-warning", textClass: "text-warning" },
    3: { label: "Good", barClass: "bg-accent", textClass: "text-accent" },
    4: { label: "Strong", barClass: "bg-success", textClass: "text-success" },
  };
  return { score: clamped, ...meta[clamped], checks };
}

/** Server rule: at least 8 chars, with a letter and a number. */
export function passwordMeetsPolicy(password: string): boolean {
  const value = password || "";
  return value.length >= 8 && value.length <= 128 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

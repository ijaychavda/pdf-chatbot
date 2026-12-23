import { API_BASE, ApiError, tryRefreshSession } from "@/lib/api";

const STOP_WORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can", "had", "her", "was", "one", "our", "out",
  "has", "his", "how", "its", "may", "new", "now", "old", "see", "two", "way", "who", "did", "get", "let", "put",
  "say", "she", "too", "use", "with", "that", "this", "from", "they", "will", "have", "been", "were", "into", "than",
  "then", "them", "their", "there", "these", "those", "such", "also", "more", "most", "some", "only", "over", "very",
  "when", "what", "which", "while", "where", "about", "after", "before", "between", "under", "above", "each", "other",
  "shall", "must", "should", "would", "could", "being", "does", "done", "upon", "within", "thereof", "herein", "per",
]);

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Turn a citation snippet into a small set of distinctive search tokens. */
export function tokenizeSnippet(snippet: string, limit = 28): string[] {
  const words = (snippet || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .toLowerCase()
    .split(/[^a-z0-9%$.'-]+/)
    .map((word) => word.replace(/^[.'-]+|[.'-]+$/g, ""))
    .filter((word) => word.length >= 4 && word.length <= 28 && !STOP_WORDS.has(word) && !/^\d+$/.test(word));
  const unique = Array.from(new Set(words));
  // Prefer longer, more distinctive tokens first.
  unique.sort((a, b) => b.length - a.length);
  return unique.slice(0, limit);
}

/**
 * Return HTML for a PDF.js text-layer item with citation tokens highlighted in yellow and
 * the current in-PDF search query highlighted in blue. Output is HTML-escaped.
 */
export function highlightTextItem(str: string, tokens: string[], query: string): string {
  const phrase = (query || "").trim();
  const parts = [...tokens];
  const hasPhrase = phrase.length >= 2;
  if (!hasPhrase && parts.length === 0) return escapeHtml(str);
  // For long queries, also match individual significant words (helps when PDF.js splits a phrase across items).
  const queryWords = hasPhrase
    ? phrase
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => word.length >= 3)
    : [];
  const matchables = [...(hasPhrase ? [phrase] : []), ...queryWords, ...parts];
  const unique = Array.from(new Set(matchables.filter(Boolean))).sort((a, b) => b.length - a.length);
  if (unique.length === 0) return escapeHtml(str);
  const tokenSet = new Set(tokens.map((token) => token.toLowerCase()));
  let regex: RegExp;
  try {
    regex = new RegExp(`(${unique.map(escapeRegExp).join("|")})`, "gi");
  } catch {
    return escapeHtml(str);
  }
  const pieces = str.split(regex);
  if (pieces.length === 1) return escapeHtml(str);
  let html = "";
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (!piece) continue;
    if (index % 2 === 1) {
      const cls = tokenSet.has(piece.toLowerCase()) ? "pdf-highlight" : "pdf-search-hit";
      html += `<mark class="${cls}">${escapeHtml(piece)}</mark>`;
    } else {
      html += escapeHtml(piece);
    }
  }
  return html;
}

/** Find pages that contain the query (case-insensitive substring across a page's text items). */
export function textContentContains(items: { str?: string }[], query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  const joined = items
    .map((item) => item.str || "")
    .join(" ")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return joined.includes(needle);
}

/** Shorten a snippet around the first matched token for display in the citation sheet. */
export function excerptAround(snippet: string, query: string, radius = 90): string {
  const clean = (snippet || "").replace(/\s+/g, " ").trim();
  const needle = (query || "").trim().toLowerCase();
  if (!needle || clean.length <= radius * 2) return clean;
  const at = clean.toLowerCase().indexOf(needle);
  if (at === -1) return clean;
  const start = Math.max(0, at - radius);
  const end = Math.min(clean.length, at + needle.length + radius);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end).trim()}${end < clean.length ? "…" : ""}`;
}

/** Fetch the raw PDF bytes for a document, refreshing the session once on 401. */
export async function fetchDocumentFile(documentId: string, signal?: AbortSignal, retried = false): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/documents/${documentId}/file`, {
      credentials: "include",
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the server to load this PDF.", 0, "NETWORK_ERROR");
  }
  if (res.status === 401 && !retried) {
    const refreshed = await tryRefreshSession();
    if (refreshed) return fetchDocumentFile(documentId, signal, true);
  }
  if (!res.ok) {
    let message = res.status === 404 ? "This PDF is no longer available." : "Couldn't load this PDF.";
    try {
      const body = (await res.json()) as { detail?: string };
      if (body && typeof body.detail === "string") message = body.detail;
    } catch {
      // keep the default message
    }
    throw new ApiError(message, res.status, "FILE_FETCH_FAILED");
  }
  return res.arrayBuffer();
}

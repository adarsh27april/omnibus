import type { WorkKind } from "@omnibus/shared";

/**
 * Normalisation rules from docs/product-specs/05-search-and-sources.md:
 * trim and collapse whitespace, keep casing, ISO alpha-2 country codes, dedupe arrays,
 * ratings always 0–10, years always integers.
 */

export function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 0 ? text : undefined;
}

export function cleanArray(values: readonly unknown[] | null | undefined): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const text = clean(value);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(text);
  }
  return output;
}

export function cleanCountries(values: readonly unknown[] | null | undefined): string[] {
  return cleanArray(values).map((country) => country.toLowerCase());
}

export function toYear(value: unknown): number | undefined {
  const year = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(year)) return undefined;
  if (year < 1800 || year > 2200) return undefined;
  return Math.trunc(year);
}

export function yearFromDate(value: unknown): number | undefined {
  const text = clean(value);
  if (!text) return undefined;
  const match = /^(\d{4})/.exec(text);
  return match?.[1] ? toYear(match[1]) : undefined;
}

export function rating10(value: unknown, scale: 10 | 100 = 10): number | undefined {
  const score = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  if (!Number.isFinite(score) || score <= 0) return undefined;
  const normalised = scale === 100 ? score / 10 : score;
  if (normalised <= 0 || normalised > 10) return undefined;
  return Math.round(normalised * 10) / 10;
}

export function positiveInt(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(number) || number <= 0) return undefined;
  return Math.trunc(number);
}

/** Totals legitimately include zero; episode counts and runtimes do not. */
export function nonNegativeInt(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(number) || number < 0) return undefined;
  return Math.trunc(number);
}

/** Only http(s) URLs reach the API; a broken upstream path must not break the contract. */
export function safeUrl(value: unknown): string | undefined {
  const text = clean(value);
  if (!text) return undefined;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

export function stripHtml(value: unknown): string | undefined {
  const text = clean(value);
  if (!text) return undefined;
  const plain = text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (entity) => HTML_ENTITIES[entity] ?? " ");
  return clean(plain);
}

export const KIND_LABEL: Record<WorkKind, string> = {
  movie: "Movie",
  series: "Series",
  anime: "Anime",
  book: "Book",
  manga: "Manga",
};

import { sourcePriority } from "../../adapters";
import type { SearchQuery, TitleCandidate } from "../../shared";

/**
 * Ranking contract: docs/product-specs/05-search-and-sources.md.
 * Deterministic, explainable and independent of cross-source score scales.
 */

function normalise(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function tokens(text: string): string[] {
  return normalise(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0);
}

/** Dice coefficient over token sets; 1 when every query token appears. */
function similarity(title: string, query: string): number {
  const titleTokens = new Set(tokens(title));
  const queryTokens = new Set(tokens(query));
  if (titleTokens.size === 0 || queryTokens.size === 0) return 0;

  let overlap = 0;
  for (const token of queryTokens) {
    if (titleTokens.has(token)) overlap += 1;
  }
  return (2 * overlap) / (titleTokens.size + queryTokens.size);
}

function bucket(title: string, query: string): number {
  const value = normalise(title);
  const wanted = normalise(query);
  if (value === wanted) return 0;
  if (value.startsWith(wanted)) return 1;
  if (tokens(value).includes(wanted)) return 2;
  return 3;
}

export function dedupeCandidates(candidates: readonly TitleCandidate[]): TitleCandidate[] {
  const seen = new Set<string>();
  const output: TitleCandidate[] = [];
  for (const candidate of candidates) {
    const key = `${candidate.source}:${candidate.externalId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(candidate);
  }
  return output;
}

export function applyFilters(
  candidates: readonly TitleCandidate[],
  query: Pick<SearchQuery, "countries" | "genres" | "yearFrom" | "yearTo">,
): TitleCandidate[] {
  const countries = query.countries.map((country) => country.toLowerCase());
  const genres = query.genres.map((genre) => genre.toLowerCase());

  return candidates.filter((candidate) => {
    if (countries.length > 0) {
      const matches = candidate.countries.some((country) =>
        countries.includes(country.toLowerCase()),
      );
      if (!matches) return false;
    }

    if (genres.length > 0) {
      const matches = candidate.genres.some((genre) => genres.includes(genre.toLowerCase()));
      if (!matches) return false;
    }

    if (query.yearFrom !== undefined && (candidate.year ?? 0) < query.yearFrom) return false;
    if (query.yearTo !== undefined && (candidate.year ?? 0) > query.yearTo) return false;

    return true;
  });
}

export function rankCandidates(
  candidates: readonly TitleCandidate[],
  query: string,
): TitleCandidate[] {
  return [...candidates].sort((a, b) => {
    const bucketDelta = bucket(a.title, query) - bucket(b.title, query);
    if (bucketDelta !== 0) return bucketDelta;

    const similarityDelta = similarity(b.title, query) - similarity(a.title, query);
    if (Math.abs(similarityDelta) > 0.0001) return similarityDelta;

    const popularityDelta = (b.popularity ?? -1) - (a.popularity ?? -1);
    if (popularityDelta !== 0) return popularityDelta;

    const priorityDelta = sourcePriority(a.source) - sourcePriority(b.source);
    if (priorityDelta !== 0) return priorityDelta;

    return a.externalId.localeCompare(b.externalId);
  });
}

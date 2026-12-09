import type { TitleCandidate, TitleKind } from "../shared";

/**
 * Contract shared by every source. Mirrors docs/product-specs/05-search-and-sources.md.
 *
 * Adapters return normalised candidates, never raw payloads, never write to the database,
 * and never throw for expected upstream failures — they return a typed failure instead.
 */
export interface SearchInput {
  query: string;
  kinds: TitleKind[];
  countries: string[];
  genres: string[];
  yearFrom?: number;
  yearTo?: number;
  limit: number;
  page: number;
}

export type SourceFailure = "timeout" | "error" | "rate_limited" | "disabled";

export interface AdapterResult {
  candidates: TitleCandidate[];
  /** Present when the source could not answer; the service reports it in `sources`. */
  failure?: SourceFailure;
  error?: string;
  /** Upstream total, when the source reports one. */
  total?: number;
}

export interface SourceAdapter {
  readonly id: string;
  readonly kinds: readonly TitleKind[];
  /** False when the source is missing configuration, for example a TMDB key. */
  readonly enabled: boolean;
  search(input: SearchInput, signal: AbortSignal): Promise<AdapterResult>;
  get(externalId: string, signal: AbortSignal): Promise<TitleCandidate | null>;
}

export interface AdapterOptions {
  userAgent: string;
  tmdbApiKey?: string | undefined;
}

export function intersectKinds(
  supported: readonly TitleKind[],
  requested: readonly TitleKind[],
): TitleKind[] {
  if (requested.length === 0) return [...supported];
  return supported.filter((kind) => requested.includes(kind));
}

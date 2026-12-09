import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { intersectKinds, type SourceAdapter } from "../../adapters";
import type {
  SearchQuery,
  SearchResponse,
  SourceReport,
  TitleCandidate,
} from "../../shared";
import { TitlesRepository } from "../titles/titles.repository";
import { ADAPTERS } from "./adapters.provider";
import { applyFilters, dedupeCandidates, rankCandidates } from "./ranking";

const SOURCE_TIMEOUT_MS = 2_000;
const REQUEST_BUDGET_MS = 3_000;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @Inject(ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly titles: TitlesRepository,
  ) {}

  async search(input: SearchQuery): Promise<SearchResponse> {
    const startedAt = Date.now();

    const runnable = this.adapters.filter(
      (adapter) => intersectKinds(adapter.kinds, input.kinds).length > 0,
    );

    if (runnable.length === 0) {
      return {
        query: input.q,
        page: input.page,
        limit: input.limit,
        total: null,
        partial: false,
        tookMs: Date.now() - startedAt,
        sources: [],
        results: [],
      };
    }

    const budget = AbortSignal.timeout(REQUEST_BUDGET_MS);
    const settled = await Promise.all(
      runnable.map(async (adapter) => ({
        adapter,
        result: await adapter.search(
          {
            query: input.q,
            kinds: intersectKinds(adapter.kinds, input.kinds),
            countries: input.countries,
            genres: input.genres,
            ...(input.yearFrom !== undefined ? { yearFrom: input.yearFrom } : {}),
            ...(input.yearTo !== undefined ? { yearTo: input.yearTo } : {}),
            limit: input.limit,
            page: input.page,
          },
          AbortSignal.any([budget, AbortSignal.timeout(SOURCE_TIMEOUT_MS)]),
        ),
      })),
    );

    const sources: SourceReport[] = [];
    const merged: TitleCandidate[] = [];
    const totals: number[] = [];
    let failures = 0;
    let successes = 0;

    for (const { adapter, result } of settled) {
      if (result.failure) {
        // A source that is simply not configured did not fail; it could not be asked.
        if (result.failure !== "disabled") failures += 1;
      } else {
        successes += 1;
        if (typeof result.total === "number") totals.push(result.total);
      }

      sources.push({
        id: adapter.id,
        status: result.failure ?? "ok",
        count: result.candidates.length,
        error: result.error ?? null,
      });
      merged.push(...result.candidates);
    }

    if (successes === 0 && failures > 0) {
      throw new ServiceUnavailableException({
        title: "Service unavailable",
        code: "source_unavailable",
        message: "No source could answer this search. Try again shortly.",
      });
    }

    // Persist everything the sources returned, before filters, so the catalog keeps growing.
    const candidates = dedupeCandidates(merged);
    const storedIds = await this.persist(candidates);
    const ranked = rankCandidates(applyFilters(candidates, input), input.q);
    const results = storedIds
      ? this.applyStoredIds(ranked, storedIds)
      : await this.annotateStoredIds(ranked);

    const response: SearchResponse = {
      query: input.q,
      page: input.page,
      limit: input.limit,
      total:
        successes > 0 && totals.length === successes
          ? totals.reduce((sum, value) => sum + value, 0)
          : null,
      partial: failures > 0,
      tookMs: Date.now() - startedAt,
      sources,
      results,
    };

    return response;
  }

  /**
   * Writes the live candidates to the catalog (phase 1 of docs/plans/search-catalog.md).
   * A failed write is logged and never fails the search; `null` means the caller should
   * fall back to reading existing ids.
   */
  private async persist(candidates: TitleCandidate[]): Promise<Map<string, string> | null> {
    if (candidates.length === 0) return new Map();

    try {
      return await this.titles.upsertMany(candidates);
    } catch (error) {
      this.logger.warn(
        `catalog_write_failed: ${error instanceof Error ? error.message : "unknown"} ` +
          `(${candidates.length} candidates)`,
      );
      return null;
    }
  }

  private applyStoredIds(
    candidates: TitleCandidate[],
    stored: Map<string, string>,
  ): TitleCandidate[] {
    if (stored.size === 0) return candidates;

    return candidates.map((candidate) => {
      const id = stored.get(`${candidate.source}:${candidate.externalId}`);
      return id ? { ...candidate, id } : candidate;
    });
  }

  /** Fills `id` for titles that are already stored. A database hiccup must not fail a search. */
  private async annotateStoredIds(candidates: TitleCandidate[]): Promise<TitleCandidate[]> {
    if (candidates.length === 0) return candidates;

    try {
      const stored = await this.titles.findStoredIds(
        candidates.map(({ source, externalId }) => ({ source, externalId })),
      );
      return this.applyStoredIds(candidates, stored);
    } catch {
      return candidates;
    }
  }
}

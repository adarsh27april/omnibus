import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { intersectKinds, type SourceAdapter } from "../../adapters";
import { ENV, type Env } from "../../config/env";
import type {
  SearchQuery,
  SearchResponse,
  SourceReport,
  TitleCandidate,
} from "../../shared";
import { TitlesRepository } from "../titles/titles.repository";
import { ADAPTERS } from "./adapters.provider";
import {
  CatalogRepository,
  normaliseFilters,
  normaliseQuery,
  queryKey,
} from "./catalog.repository";
import { applyFilters, dedupeCandidates, rankCandidates } from "./ranking";

const SOURCE_TIMEOUT_MS = 2_000;
const REQUEST_BUDGET_MS = 3_000;
const DAY_MS = 24 * 60 * 60 * 1_000;
const EMPTY_RESULT_TTL_MS = 60 * 1_000;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @Inject(ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly titles: TitlesRepository,
    private readonly catalog: CatalogRepository,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async search(input: SearchQuery): Promise<SearchResponse> {
    return this.env.SEARCH_DB_FIRST
      ? this.searchCatalogFirst(input)
      : this.searchLive(input, false);
  }

  /**
   * Phase 2 of docs/plans/search-catalog.md. Answer from Postgres when it already has enough
   * matches or was asked upstream recently; otherwise fall through to the live fan-out.
   */
  private async searchCatalogFirst(input: SearchQuery): Promise<SearchResponse> {
    const startedAt = Date.now();

    try {
      const page = await this.catalog.search(input);
      const key = queryKey(input);
      const ledger = await this.catalog.readLedger(key);
      const fresh =
        ledger !== null &&
        Date.now() - ledger.fetchedAt.getTime() < this.ledgerTtlMs(input, ledger.resultCount);

      if (page.total >= this.env.SEARCH_AUTO_LIVE_MIN || fresh) {
        return {
          query: input.q,
          page: input.page,
          limit: input.limit,
          total: page.total,
          partial: false,
          tookMs: Date.now() - startedAt,
          sources: [],
          results: page.results,
        };
      }
    } catch (error) {
      // The catalog is an optimisation. If it cannot answer, live still can.
      this.logger.warn(
        `catalog_read_failed: ${error instanceof Error ? error.message : "unknown"}`,
      );
      return this.searchLive(input, true, startedAt);
    }

    return this.searchLive(input, false, startedAt);
  }

  private async searchLive(
    input: SearchQuery,
    degraded: boolean,
    startedAt = Date.now(),
  ): Promise<SearchResponse> {
    const runnable = this.adapters.filter(
      (adapter) => intersectKinds(adapter.kinds, input.kinds).length > 0,
    );

    if (runnable.length === 0) {
      return {
        query: input.q,
        page: input.page,
        limit: input.limit,
        total: null,
        partial: degraded,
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
    const numbered = storedIds
      ? this.applyStoredIds(ranked, storedIds)
      : await this.annotateStoredIds(ranked);
    // Match the catalog path's page/limit window so flipping SEARCH_DB_FIRST does not
    // change what a given page contains.
    const offset = (input.page - 1) * input.limit;
    const results = numbered.slice(offset, offset + input.limit);

    if (this.env.SEARCH_DB_FIRST) {
      await this.recordFetch(input, results.length, sources);
    }

    return {
      query: input.q,
      page: input.page,
      limit: input.limit,
      total:
        successes > 0 && totals.length === successes
          ? totals.reduce((sum, value) => sum + value, 0)
          : null,
      partial: degraded || failures > 0,
      tookMs: Date.now() - startedAt,
      sources,
      results,
    };
  }

  /** One TTL per query: books can be stale for longer than video and anime. */
  private ledgerTtlMs(input: SearchQuery, resultCount: number): number {
    if (resultCount === 0) return EMPTY_RESULT_TTL_MS;

    const booksOnly =
      input.kinds.length > 0 && input.kinds.every((kind) => kind === "book");
    return booksOnly ? 7 * DAY_MS : DAY_MS;
  }

  private async recordFetch(
    input: SearchQuery,
    resultCount: number,
    sources: SourceReport[],
  ): Promise<void> {
    try {
      await this.catalog.recordFetch({
        queryKey: queryKey(input),
        query: normaliseQuery(input.q),
        filters: normaliseFilters(input),
        resultCount,
        sources,
      });
    } catch (error) {
      this.logger.warn(
        `search_ledger_write_failed: ${error instanceof Error ? error.message : "unknown"}`,
      );
    }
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

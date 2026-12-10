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
import {
  CatalogRepository,
  normaliseFilters,
  normaliseQuery,
  queryKey,
} from "./catalog.repository";
import { applyFilters, dedupeCandidates, rankCandidates } from "./ranking";

const SOURCE_TIMEOUT_MS = 2_000;
const REQUEST_BUDGET_MS = 3_000;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly liveInFlight = new Map<string, Promise<SearchResponse>>();

  constructor(
    @Inject(ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly titles: TitlesRepository,
    private readonly catalog: CatalogRepository,
  ) {}

  /**
   * The catalog is the default. Providers are only called when the caller asks with `mode=live`,
   * so a search is free unless a human explicitly requests a fetch.
   */
  async search(input: SearchQuery): Promise<SearchResponse> {
    return input.mode === "live" ? this.searchLiveOnce(input) : this.searchCatalog(input);
  }

  /**
   * One in-process fan-out per identical live request. The key includes pagination because
   * `queryKey()` deliberately ignores it for the ledger.
   */
  private searchLiveOnce(input: SearchQuery): Promise<SearchResponse> {
    const key = `${queryKey(input)}:${input.page}:${input.limit}`;
    const running = this.liveInFlight.get(key);
    if (running) return running;

    const run = this.searchLive(input).finally(() => {
      this.liveInFlight.delete(key);
    });
    this.liveInFlight.set(key, run);
    return run;
  }

  private async searchCatalog(input: SearchQuery): Promise<SearchResponse> {
    const startedAt = Date.now();

    try {
      const page = await this.catalog.search(input);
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
    } catch (error) {
      this.logger.warn(
        `catalog_read_failed: ${error instanceof Error ? error.message : "unknown"}`,
      );
      throw new ServiceUnavailableException({
        title: "Service unavailable",
        code: "catalog_unavailable",
        message: "The title catalog is unavailable. Try again shortly.",
      });
    }
  }

  private async searchLive(input: SearchQuery): Promise<SearchResponse> {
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
    const numbered = storedIds
      ? this.applyStoredIds(ranked, storedIds)
      : await this.annotateStoredIds(ranked);
    // Match the catalog path's page/limit window so both modes page the same way.
    const offset = (input.page - 1) * input.limit;
    const results = numbered.slice(offset, offset + input.limit);

    await this.recordFetch(input, results.length, sources);

    return {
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

import { createHash } from "node:crypto";
import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { intersectKinds, type SourceAdapter } from "@omnibus/adapters";
import type {
  SearchQuery,
  SearchResponse,
  SourceReport,
  WorkCandidate,
} from "@omnibus/shared";
import { CacheService } from "../cache/cache.service";
import { WorksRepository } from "../works/works.repository";
import { ADAPTERS } from "./adapters.provider";
import { applyFilters, dedupeCandidates, rankCandidates } from "./ranking";

const SOURCE_TIMEOUT_MS = 2_000;
const REQUEST_BUDGET_MS = 3_000;
const CACHE_TTL_SECONDS = 300;
const EMPTY_CACHE_TTL_SECONDS = 60;

function cacheKey(input: SearchQuery): string {
  const fingerprint = JSON.stringify({
    v: 1,
    q: input.q.toLowerCase(),
    kinds: [...input.kinds].sort(),
    countries: [...input.countries].map((value) => value.toLowerCase()).sort(),
    genres: [...input.genres].map((value) => value.toLowerCase()).sort(),
    yearFrom: input.yearFrom ?? null,
    yearTo: input.yearTo ?? null,
    page: input.page,
    limit: input.limit,
  });
  return `search:v1:${createHash("sha256").update(fingerprint).digest("hex")}`;
}

@Injectable()
export class SearchService {
  constructor(
    @Inject(ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly cache: CacheService,
    private readonly works: WorksRepository,
  ) {}

  async search(input: SearchQuery): Promise<SearchResponse> {
    const startedAt = Date.now();
    const key = cacheKey(input);

    const cached = await this.cache.getJson<SearchResponse>(key);
    if (cached) return { ...cached, tookMs: Date.now() - startedAt };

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
    const merged: WorkCandidate[] = [];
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

    const ranked = rankCandidates(dedupeCandidates(applyFilters(merged, input)), input.q);
    const results = await this.annotateStoredIds(ranked);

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

    await this.cache.setJson(
      key,
      response,
      results.length === 0 ? EMPTY_CACHE_TTL_SECONDS : CACHE_TTL_SECONDS,
    );

    return response;
  }

  /** Fills `id` for works that are already stored. A database hiccup must not fail a search. */
  private async annotateStoredIds(candidates: WorkCandidate[]): Promise<WorkCandidate[]> {
    if (candidates.length === 0) return candidates;

    try {
      const stored = await this.works.findStoredIds(
        candidates.map(({ source, externalId }) => ({ source, externalId })),
      );
      if (stored.size === 0) return candidates;

      return candidates.map((candidate) => {
        const id = stored.get(`${candidate.source}:${candidate.externalId}`);
        return id ? { ...candidate, id } : candidate;
      });
    } catch {
      return candidates;
    }
  }
}

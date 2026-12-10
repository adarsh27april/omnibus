import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceAdapter } from "../../adapters";
import { loadEnv, type Env } from "../../config/env";
import type { SearchQuery, Title, TitleCandidate } from "../../shared";
import type { TitlesRepository } from "../titles/titles.repository";
import type { CatalogRepository } from "./catalog.repository";
import { SearchService } from "./search.service";

const query: SearchQuery = {
  q: "dune",
  kinds: [],
  countries: [],
  genres: [],
  page: 1,
  limit: 20,
};

function candidate(overrides: Partial<TitleCandidate> = {}): TitleCandidate {
  return {
    source: "tmdb",
    externalId: "1",
    kind: "movie",
    title: "Dune",
    countries: [],
    genres: [],
    platforms: [],
    ...overrides,
  };
}

interface FakeAdapter extends SourceAdapter {
  calls: number;
}

function fakeAdapter(
  id: string,
  kinds: SourceAdapter["kinds"],
  response: Awaited<ReturnType<SourceAdapter["search"]>> | (() => never),
): FakeAdapter {
  const adapter: FakeAdapter = {
    id,
    kinds,
    enabled: true,
    calls: 0,
    async search() {
      adapter.calls += 1;
      if (typeof response === "function") return response();
      return response;
    },
    async get() {
      return null;
    },
  };
  return adapter;
}

function emptyRepository(): TitlesRepository {
  return {
    findById: vi.fn(async () => null),
    findStoredIds: vi.fn(async () => new Map<string, string>()),
    upsertMany: vi.fn(async () => new Map<string, string>()),
  } as unknown as TitlesRepository;
}

function storedTitle(externalId: string, id: string): Title {
  return {
    ...candidate({ externalId }),
    id,
    updatedAt: "2026-12-09T00:00:00.000Z",
  };
}

function emptyCatalog(): CatalogRepository {
  return {
    search: vi.fn(async () => ({ results: [], total: 0 })),
    readLedger: vi.fn(async () => null),
    recordFetch: vi.fn(async () => undefined),
  } as unknown as CatalogRepository;
}

const defaultEnv: Env = loadEnv({ NODE_ENV: "test" });
const dbFirstEnv: Env = loadEnv({ NODE_ENV: "test", SEARCH_DB_FIRST: "true" });

function makeService(
  adapters: SourceAdapter[],
  repository: TitlesRepository,
  options: { catalog?: CatalogRepository; env?: Env } = {},
): SearchService {
  return new SearchService(
    adapters,
    repository,
    options.catalog ?? emptyCatalog(),
    options.env ?? defaultEnv,
  );
}

describe("SearchService", () => {
  let repository: TitlesRepository;

  beforeEach(() => {
    repository = emptyRepository();
  });

  it("merges sources, reports each status and ranks the results", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie", "series"], {
      candidates: [candidate({ title: "Dune: Part Two", externalId: "2", popularity: 99 })],
      total: 40,
    });
    const anilist = fakeAdapter("anilist", ["anime", "manga"], {
      candidates: [candidate({ source: "anilist", kind: "anime", externalId: "3", title: "Dune" })],
      total: 2,
    });
    const service = makeService([tmdb, anilist], repository);

    const response = await service.search(query);

    expect(response.partial).toBe(false);
    expect(response.total).toBe(42);
    expect(response.sources.map((source) => source.status)).toEqual(["ok", "ok"]);
    expect(response.results[0]?.title).toBe("Dune");
    expect(response.results[1]?.title).toBe("Dune: Part Two");
  });

  it("returns partial results when one source fails", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const anilist = fakeAdapter("anilist", ["anime"], {
      candidates: [],
      failure: "timeout",
      error: "timed out",
    });
    const service = makeService([tmdb, anilist], repository);

    const response = await service.search(query);

    expect(response.partial).toBe(true);
    expect(response.results).toHaveLength(1);
    expect(response.sources).toContainEqual({
      id: "anilist",
      status: "timeout",
      count: 0,
      error: "timed out",
    });
    expect(response.total).toBeNull();
  });

  it("fails with 503 source_unavailable when every source fails", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [], failure: "error" });
    const anilist = fakeAdapter("anilist", ["anime"], { candidates: [], failure: "error" });
    const service = makeService([tmdb, anilist], repository);

    await expect(service.search(query)).rejects.toMatchObject({
      status: 503,
      response: { code: "source_unavailable" },
    });
  });

  it("only calls adapters whose kinds intersect the request", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie", "series"], { candidates: [] });
    const anilist = fakeAdapter("anilist", ["anime", "manga"], { candidates: [] });
    const openlibrary = fakeAdapter("openlibrary", ["book"], { candidates: [] });
    const service = makeService([tmdb, anilist, openlibrary], repository);

    const response = await service.search({ ...query, kinds: ["anime"] });

    expect(tmdb.calls).toBe(0);
    expect(openlibrary.calls).toBe(0);
    expect(anilist.calls).toBe(1);
    expect(response.sources.map((source) => source.id)).toEqual(["anilist"]);
  });

  it("applies country, genre and year filters after merging", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], {
      candidates: [
        candidate({ externalId: "1", title: "Dune", countries: ["us"], genres: ["Science Fiction"], year: 2021 }),
        candidate({ externalId: "2", title: "Dune Drifter", countries: ["gb"], genres: ["Drama"], year: 2020 }),
      ],
    });
    const service = makeService([tmdb], repository);

    const response = await service.search({ ...query, countries: ["US"], yearFrom: 2021 });

    expect(response.results.map((result) => result.externalId)).toEqual(["1"]);
  });

  it("does not cache in-process; the catalog replaces the response cache", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const service = makeService([tmdb], repository);

    await service.search(query);
    await service.search(query);

    expect(tmdb.calls).toBe(2);
  });

  it("treats an unconfigured source as disabled, not as a partial failure", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], {
      candidates: [],
      failure: "disabled",
      error: "TMDB_API_KEY not set",
    });
    const service = makeService([tmdb], repository);

    const response = await service.search({ ...query, kinds: ["movie"] });

    expect(response.partial).toBe(false);
    expect(response.results).toEqual([]);
    expect(response.sources).toEqual([
      { id: "tmdb", status: "disabled", count: 0, error: "TMDB_API_KEY not set" },
    ]);
  });

  it("persists live candidates and annotates their stored ids", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    repository = {
      findById: vi.fn(async () => null),
      findStoredIds: vi.fn(async () => new Map<string, string>()),
      upsertMany: vi.fn(async () => new Map([["tmdb:1", "42"]])),
    } as unknown as TitlesRepository;
    const service = makeService([tmdb], repository);

    const response = await service.search(query);

    expect(repository.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ source: "tmdb", externalId: "1" }),
    ]);
    expect(repository.findStoredIds).not.toHaveBeenCalled();
    expect(response.results[0]?.id).toBe("42");
  });

  it("persists filtered-out candidates so the catalog keeps growing", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], {
      candidates: [
        candidate({ externalId: "1", title: "Dune", countries: ["us"], year: 2021 }),
        candidate({ externalId: "2", title: "Dune Drifter", countries: ["gb"], year: 2020 }),
      ],
    });
    const service = makeService([tmdb], repository);

    const response = await service.search({ ...query, countries: ["US"] });

    expect(response.results.map((result) => result.externalId)).toEqual(["1"]);
    expect(repository.upsertMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ externalId: "1" }),
        expect.objectContaining({ externalId: "2" }),
      ]),
    );
  });

  it("survives a database failure while writing and annotating", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    repository = {
      findById: vi.fn(async () => null),
      findStoredIds: vi.fn(async () => {
        throw new Error("database down");
      }),
      upsertMany: vi.fn(async () => {
        throw new Error("database down");
      }),
    } as unknown as TitlesRepository;
    const service = makeService([tmdb], repository);

    const response = await service.search(query);

    expect(response.results).toHaveLength(1);
    expect(response.results[0]?.id).toBeUndefined();
  });

  it("answers from the catalog when it has enough matches", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [] });
    const catalog = emptyCatalog();
    catalog.search = vi.fn(async () => ({ results: [storedTitle("1", "9")], total: 5 }));
    const service = makeService([tmdb], repository, { catalog, env: dbFirstEnv });

    const response = await service.search(query);

    expect(tmdb.calls).toBe(0);
    expect(response.total).toBe(5);
    expect(response.results[0]?.id).toBe("9");
    expect(response.sources).toEqual([]);
    expect(catalog.recordFetch).not.toHaveBeenCalled();
  });

  it("answers from the catalog when the ledger is fresh even below the threshold", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [] });
    const catalog = emptyCatalog();
    catalog.search = vi.fn(async () => ({ results: [], total: 0 }));
    catalog.readLedger = vi.fn(async () => ({ fetchedAt: new Date(), resultCount: 0 }));
    const service = makeService([tmdb], repository, { catalog, env: dbFirstEnv });

    const response = await service.search(query);

    expect(tmdb.calls).toBe(0);
    expect(response.total).toBe(0);
  });

  it("fans out when the catalog is thin and the ledger is stale", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const catalog = emptyCatalog();
    catalog.search = vi.fn(async () => ({ results: [], total: 0 }));
    catalog.readLedger = vi.fn(async () => ({
      fetchedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1_000),
      resultCount: 10,
    }));
    const service = makeService([tmdb], repository, { catalog, env: dbFirstEnv });

    const response = await service.search(query);

    expect(tmdb.calls).toBe(1);
    expect(response.results).toHaveLength(1);
    expect(catalog.recordFetch).toHaveBeenCalledWith(
      expect.objectContaining({ resultCount: 1, query: "dune" }),
    );
  });

  it("falls back to live and marks the response partial when the catalog fails", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const catalog = emptyCatalog();
    catalog.search = vi.fn(async () => {
      throw new Error("database down");
    });
    const service = makeService([tmdb], repository, { catalog, env: dbFirstEnv });

    const response = await service.search(query);

    expect(tmdb.calls).toBe(1);
    expect(response.partial).toBe(true);
    expect(response.results).toHaveLength(1);
  });

  it("does not write the ledger when DB-first is off", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const catalog = emptyCatalog();
    const service = makeService([tmdb], repository, { catalog });

    await service.search(query);

    expect(catalog.recordFetch).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceAdapter } from "../../adapters";
import type { SearchQuery, TitleCandidate } from "../../shared";
import type { TitlesRepository } from "../titles/titles.repository";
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
    const service = new SearchService([tmdb, anilist], repository);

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
    const service = new SearchService([tmdb, anilist], repository);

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
    const service = new SearchService([tmdb, anilist], repository);

    await expect(service.search(query)).rejects.toMatchObject({
      status: 503,
      response: { code: "source_unavailable" },
    });
  });

  it("only calls adapters whose kinds intersect the request", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie", "series"], { candidates: [] });
    const anilist = fakeAdapter("anilist", ["anime", "manga"], { candidates: [] });
    const openlibrary = fakeAdapter("openlibrary", ["book"], { candidates: [] });
    const service = new SearchService([tmdb, anilist, openlibrary], repository);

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
    const service = new SearchService([tmdb], repository);

    const response = await service.search({ ...query, countries: ["US"], yearFrom: 2021 });

    expect(response.results.map((result) => result.externalId)).toEqual(["1"]);
  });

  it("does not cache in-process; the catalog replaces the response cache", async () => {
    const tmdb = fakeAdapter("tmdb", ["movie"], { candidates: [candidate()] });
    const service = new SearchService([tmdb], repository);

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
    const service = new SearchService([tmdb], repository);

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
    const service = new SearchService([tmdb], repository);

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
    const service = new SearchService([tmdb], repository);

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
    const service = new SearchService([tmdb], repository);

    const response = await service.search(query);

    expect(response.results).toHaveLength(1);
    expect(response.results[0]?.id).toBeUndefined();
  });
});

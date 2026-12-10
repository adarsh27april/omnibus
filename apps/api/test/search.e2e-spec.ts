import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import type { SourceAdapter } from "../src/adapters";
import type { Title } from "../src/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.config";
import { ADAPTERS } from "../src/modules/search/adapters.provider";
import { CatalogRepository } from "../src/modules/search/catalog.repository";
import { TitlesRepository } from "../src/modules/titles/titles.repository";

function adapter(
  id: string,
  kinds: SourceAdapter["kinds"],
  search: SourceAdapter["search"],
): SourceAdapter {
  return { id, kinds, enabled: true, search, get: async () => null };
}


async function createApp(options: {
  adapters: SourceAdapter[];
  title?: Title | null;
}): Promise<NestFastifyApplication> {
  const repository = {
    findById: vi.fn(async (titleId: string) =>
      options.title && options.title.id === titleId ? options.title : null,
    ),
    findStoredIds: vi.fn(async () => new Map<string, string>()),
    upsertMany: vi.fn(async () => new Map<string, string>()),
  };
  const catalog = {
    search: vi.fn(async () => ({ results: [], total: 0 })),
    recordFetch: vi.fn(async () => undefined),
  };

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ADAPTERS)
    .useValue(options.adapters)
    .overrideProvider(TitlesRepository)
    .useValue(repository)
    .overrideProvider(CatalogRepository)
    .useValue(catalog)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

const dune = {
  source: "tmdb",
  externalId: "438631",
  kind: "movie" as const,
  title: "Dune",
  year: 2021,
  countries: ["us"],
  genres: ["Science Fiction"],
  platforms: [],
};

const frieren = {
  source: "anilist",
  externalId: "154587",
  kind: "anime" as const,
  title: "Frieren: Beyond Journey's End",
  year: 2023,
  countries: ["jp"],
  genres: ["Adventure", "Fantasy"],
  platforms: [],
};

const title: Title = {
  ...dune,
  id: "42",
  originalTitle: null,
  posterUrl: null,
  backdropUrl: null,
  overview: "Paul Atreides arrives on Arrakis.",
  originalLanguage: "en",
  runtimeMinutes: 155,
  episodes: null,
  totalPages: null,
  externalRating: 8.1,
  popularity: 100,
  updatedAt: "2026-11-29T10:00:00.000Z",
};

describe("GET /api/search", () => {
  let app: NestFastifyApplication;
  const tmdb = vi.fn(async () => ({ candidates: [dune], total: 1 }));
  const anilist = vi.fn(async () => ({ candidates: [frieren], total: 1 }));

  beforeAll(async () => {
    app = await createApp({
      adapters: [adapter("tmdb", ["movie", "series"], tmdb), adapter("anilist", ["anime", "manga"], anilist)],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns the contract shape for an explicit live search", async () => {
    const response = await app.inject({ method: "GET", url: "/api/search?q=dune&mode=live" });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({
      query: "dune",
      page: 1,
      limit: 20,
      total: 2,
      partial: false,
    });
    expect(body.sources).toEqual([
      { id: "tmdb", status: "ok", count: 1, error: null },
      { id: "anilist", status: "ok", count: 1, error: null },
    ]);
    expect(body.results).toHaveLength(2);
    expect(body.results[0].title).toBe("Dune");
    expect(typeof body.tookMs).toBe("number");
  });

  it("reads the catalog by default without calling providers", async () => {
    tmdb.mockClear();
    anilist.mockClear();

    const response = await app.inject({ method: "GET", url: "/api/search?q=dune" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ total: 0, results: [], sources: [], partial: false });
    expect(tmdb).not.toHaveBeenCalled();
    expect(anilist).not.toHaveBeenCalled();
  });

  it("treats an empty or explicit none mode as the catalog", async () => {
    tmdb.mockClear();

    for (const url of ["/api/search?q=dune&mode=", "/api/search?q=dune&mode=none"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(200);
      expect(response.json().sources).toEqual([]);
    }

    expect(tmdb).not.toHaveBeenCalled();
  });

  it("rejects any mode other than live", async () => {
    const response = await app.inject({ method: "GET", url: "/api/search?q=dune&mode=auto" });

    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].path).toBe("mode");
  });

  it("accepts a comma-separated kinds filter and skips other adapters", async () => {
    tmdb.mockClear();
    anilist.mockClear();

    const response = await app.inject({
      method: "GET",
      url: "/api/search?q=frieren&kinds=anime&mode=live",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().sources.map((source: { id: string }) => source.id)).toEqual(["anilist"]);
    expect(tmdb).not.toHaveBeenCalled();
    expect(anilist).toHaveBeenCalled();
  });

  it("rejects an empty query with validation_failed", async () => {
    const response = await app.inject({ method: "GET", url: "/api/search?q=" });

    expect(response.statusCode).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    const body = response.json();
    expect(body.code).toBe("validation_failed");
    expect(body.errors).toContainEqual({ path: "q", message: expect.any(String) });
  });

  it("rejects a limit above the maximum", async () => {
    const response = await app.inject({ method: "GET", url: "/api/search?q=dune&limit=100" });
    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].path).toBe("limit");
  });

  it("rejects an impossible year range", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/search?q=dune&yearFrom=2020&yearTo=2000",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].path).toBe("yearFrom");
  });
});

describe("GET /api/search with failing sources", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp({
      adapters: [
        adapter("tmdb", ["movie"], async () => ({ candidates: [], failure: "timeout" })),
        adapter("anilist", ["anime"], async () => ({ candidates: [], failure: "error" })),
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns 503 source_unavailable when every source fails", async () => {
    const response = await app.inject({ method: "GET", url: "/api/search?q=dune&mode=live" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      code: "source_unavailable",
      status: 503,
      type: "https://omnibus.app/problems/source_unavailable",
    });
  });
});

describe("GET /api/titles/{id}", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp({ adapters: [], title });
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns a stored title", async () => {
    const response = await app.inject({ method: "GET", url: "/api/titles/42" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ id: "42", title: "Dune", kind: "movie" });
  });

  it("returns problem+json 404 for a missing title", async () => {
    const response = await app.inject({ method: "GET", url: "/api/titles/999" });

    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.json().code).toBe("not_found");
  });

  it("returns 404 for a non-numeric id instead of touching the database", async () => {
    const response = await app.inject({ method: "GET", url: "/api/titles/abc" });
    expect(response.statusCode).toBe(404);
  });
});

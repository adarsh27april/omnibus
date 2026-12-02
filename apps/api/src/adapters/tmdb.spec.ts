import { describe, expect, it } from "vitest";
import fixture from "./fixtures/tmdb-search.json";
import { TmdbAdapter, mapTmdbItem } from "./tmdb";
import type { SearchInput } from "./types";

const input: SearchInput = {
  query: "the bear",
  kinds: [],
  countries: [],
  genres: [],
  limit: 10,
  page: 1,
};

describe("TMDB mapping", () => {
  const [movie, series] = fixture.results;

  it("maps a movie", () => {
    const candidate = mapTmdbItem(movie as never);
    expect(candidate).toMatchObject({
      source: "tmdb",
      externalId: "976893",
      kind: "movie",
      title: "Perfect Days",
      year: 2023,
      originalLanguage: "ja",
      externalRating: 7.9,
      countries: ["jp"],
    });
    expect(candidate?.posterUrl).toBe(
      "https://image.tmdb.org/t/p/w500/mjEk5Wwx6kWYkTLV6MQKpR0oCzK.jpg",
    );
    expect(candidate?.genres).toEqual(["Drama"]);
  });

  it("maps a series and resolves TV-only genre ids", () => {
    const candidate = mapTmdbItem(series as never);
    expect(candidate).toMatchObject({ kind: "series", year: 2022, externalRating: 8.6 });
    expect(candidate?.genres).toContain("Sci-Fi & Fantasy");
  });

  it("drops non-title media such as people", () => {
    expect(mapTmdbItem(fixture.results[2] as never)).toBeNull();
  });
});

describe("TMDB without a key", () => {
  it("reports itself as disabled instead of failing the search", async () => {
    const adapter = new TmdbAdapter({ userAgent: "omnibus-test" });
    expect(adapter.enabled).toBe(false);

    const result = await adapter.search(input, AbortSignal.timeout(2_000));
    expect(result.failure).toBe("disabled");
    expect(result.candidates).toEqual([]);
  });
});

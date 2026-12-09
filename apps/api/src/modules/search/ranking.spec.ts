import { describe, expect, it } from "vitest";
import type { TitleCandidate } from "../../shared";
import { applyFilters, dedupeCandidates, rankCandidates } from "./ranking";

function candidate(overrides: Partial<TitleCandidate> & Pick<TitleCandidate, "title">): TitleCandidate {
  return {
    source: "tmdb",
    externalId: overrides.title,
    kind: "movie",
    countries: [],
    genres: [],
    platforms: [],
    ...overrides,
  };
}

describe("dedupeCandidates", () => {
  it("collapses the same (source, externalId) and keeps different sources apart", () => {
    const input = [
      candidate({ title: "Perfect Days", externalId: "1" }),
      candidate({ title: "Perfect Days", externalId: "1", overview: "duplicate" }),
      candidate({ title: "Perfect Days", externalId: "1", source: "anilist" }),
    ];

    const output = dedupeCandidates(input);

    expect(output).toHaveLength(2);
    expect(output[0]?.overview).toBeUndefined();
    expect(output[1]?.source).toBe("anilist");
  });
});

describe("applyFilters", () => {
  const items = [
    candidate({ title: "A", countries: ["jp"], genres: ["Drama"], year: 2023 }),
    candidate({ title: "B", countries: ["kr"], genres: ["Comedy"], year: 2019 }),
    candidate({ title: "C", countries: [], genres: [], year: undefined }),
  ];

  it("filters by country case-insensitively", () => {
    expect(applyFilters(items, { countries: ["JP"], genres: [], yearFrom: undefined, yearTo: undefined }))
      .toHaveLength(1);
  });

  it("filters by genre and year range", () => {
    expect(
      applyFilters(items, { countries: [], genres: ["comedy"], yearFrom: 2015, yearTo: 2020 })
        .map((item) => item.title),
    ).toEqual(["B"]);
  });

  it("keeps everything when no filters are set", () => {
    expect(applyFilters(items, { countries: [], genres: [] })).toHaveLength(3);
  });
});

describe("rankCandidates", () => {
  it("orders exact, prefix, token and fuzzy matches before popularity", () => {
    const items = [
      candidate({ title: "Frieren: Beyond Journey's End", externalId: "1", popularity: 900 }),
      candidate({ title: "Frieren", externalId: "2", popularity: 10 }),
      candidate({ title: "Sousou no Frieren", externalId: "3", popularity: 800 }),
    ];

    // exact title, then prefix, then a title whose tokens contain the query
    expect(rankCandidates(items, "frieren").map((item) => item.externalId)).toEqual([
      "2",
      "1",
      "3",
    ]);
  });

  it("uses popularity, then source priority, then externalId as stable tiebreaks", () => {
    const items = [
      candidate({ title: "Dune", externalId: "b", popularity: 5 }),
      candidate({ title: "Dune", externalId: "a", popularity: 5 }),
      candidate({ title: "Dune", externalId: "c", popularity: 5, source: "anilist" }),
      candidate({ title: "Dune", externalId: "d", popularity: 50 }),
    ];

    expect(rankCandidates(items, "dune").map((item) => item.externalId)).toEqual([
      "d",
      "a",
      "b",
      "c",
    ]);
  });

  it("is deterministic for identical input", () => {
    const items = [candidate({ title: "Dune", externalId: "2" }), candidate({ title: "Dune", externalId: "1" })];
    expect(rankCandidates(items, "dune").map((item) => item.externalId)).toEqual(["1", "2"]);
    expect(rankCandidates([...items].reverse(), "dune").map((item) => item.externalId)).toEqual([
      "1",
      "2",
    ]);
  });
});

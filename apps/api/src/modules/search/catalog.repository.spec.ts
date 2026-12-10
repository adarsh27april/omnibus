import { describe, expect, it } from "vitest";
import type { SearchQuery } from "../../shared";
import { normaliseFilters, normaliseQuery, queryKey } from "./catalog.repository";

const base: SearchQuery = {
  q: "  Dune   Part Two ",
  kinds: ["movie", "anime"],
  countries: ["US", "gb"],
  genres: ["Drama", "Sci-Fi"],
  yearFrom: 2020,
  page: 1,
  limit: 20,
};

describe("catalog query normalisation", () => {
  it("trims, collapses whitespace and lowercases the query", () => {
    expect(normaliseQuery("  Dune \t  Part\u00a0Two ")).toBe("dune part two");
  });

  it("sorts kinds and lowercases countries and genres", () => {
    expect(normaliseFilters(base)).toEqual({
      kinds: ["anime", "movie"],
      countries: ["gb", "us"],
      genres: ["drama", "sci-fi"],
      yearFrom: 2020,
      yearTo: null,
    });
  });

  it("keeps the same key across case, whitespace and filter order", () => {
    const reordered: SearchQuery = {
      ...base,
      q: "dune part two",
      kinds: ["anime", "movie"],
      countries: ["GB", "us"],
      genres: ["sci-fi", "drama"],
    };

    expect(queryKey(reordered)).toBe(queryKey(base));
  });

  it("ignores pagination so page 2 reuses the page 1 fetch", () => {
    expect(queryKey({ ...base, page: 3, limit: 50 })).toBe(queryKey(base));
  });

  it("changes the key when the query, kinds or years change", () => {
    const original = queryKey(base);

    expect(queryKey({ ...base, q: "dune messiah" })).not.toBe(original);
    expect(queryKey({ ...base, kinds: ["movie"] })).not.toBe(original);
    expect(queryKey({ ...base, yearFrom: 2021 })).not.toBe(original);
    expect(queryKey({ ...base, yearTo: 2024 })).not.toBe(original);
  });
});

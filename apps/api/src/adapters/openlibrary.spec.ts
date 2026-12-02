import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/openlibrary-search.json";
import { OpenLibraryAdapter, mapOpenLibraryDoc } from "./openlibrary";
import type { SearchInput } from "./types";

const input: SearchInput = {
  query: "piranesi",
  kinds: ["book"],
  countries: [],
  genres: [],
  limit: 10,
  page: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Open Library mapping", () => {
  it("normalises a doc into a book candidate", () => {
    const candidate = mapOpenLibraryDoc(fixture.docs[0] as never);
    expect(candidate).toMatchObject({
      source: "openlibrary",
      externalId: "/works/OL17356434W",
      kind: "book",
      title: "Piranesi",
      year: 2020,
      totalPages: 245,
      originalLanguage: "eng",
      popularity: 42,
      externalRating: null,
    });
    expect(candidate?.posterUrl).toBe("https://covers.openlibrary.org/b/id/10123456-L.jpg");
    expect(candidate?.overview).toContain("Third Northern Hall");
    expect(candidate?.genres).toContain("Fantasy");
  });
});

describe("Open Library search", () => {
  it("sends query, page and limit and reports numFound", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = new OpenLibraryAdapter({ userAgent: "omnibus-test" });
    const result = await adapter.search(input, AbortSignal.timeout(2_000));

    expect(result.candidates).toHaveLength(1);
    expect(result.total).toBe(3);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("q")).toBe("piranesi");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.get("fields")).toContain("cover_i");
  });

  it("does nothing when books are not requested", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const adapter = new OpenLibraryAdapter({ userAgent: "omnibus-test" });
    const result = await adapter.search(
      { ...input, kinds: ["anime"] },
      AbortSignal.timeout(2_000),
    );

    expect(result.candidates).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

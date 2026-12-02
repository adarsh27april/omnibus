import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/anilist-search.json";
import { AniListAdapter, mapAniListMedia } from "./anilist";
import type { SearchInput } from "./types";

const input: SearchInput = {
  query: "frieren",
  kinds: ["anime"],
  countries: [],
  genres: [],
  limit: 10,
  page: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AniList mapping", () => {
  const media = fixture.data.Page.media;

  it("normalises an anime into a candidate", () => {
    const candidate = mapAniListMedia(media[0] as never);
    expect(candidate).toMatchObject({
      source: "anilist",
      externalId: "154587",
      kind: "anime",
      title: "Frieren: Beyond Journey's End",
      originalTitle: "葬送のフリーレン",
      year: 2023,
      runtimeMinutes: 24,
      episodes: 28,
      externalRating: 9.3,
      countries: ["jp"],
    });
    expect(candidate?.posterUrl).toContain("cover/large");
    expect(candidate?.overview).not.toContain("<br>");
  });

  it("falls back to romaji, then native, when there is no English title", () => {
    const base = { id: 1, type: "ANIME", startDate: { year: 2020 } } as const;
    expect(
      mapAniListMedia({ ...base, title: { english: null, romaji: "Romaji Name", native: "原生" } })
        ?.title,
    ).toBe("Romaji Name");
    expect(
      mapAniListMedia({ ...base, title: { english: null, romaji: null, native: "原生" } })?.title,
    ).toBe("原生");
  });

  it("keeps romaji casing when the English title is the same name in caps", () => {
    const candidate = mapAniListMedia({
      id: 3,
      type: "ANIME",
      title: { english: "JUJUTSU KAISEN 0", romaji: "Jujutsu Kaisen 0", native: "呪術廻戦 0" },
    });
    expect(candidate?.title).toBe("Jujutsu Kaisen 0");
    expect(candidate?.originalTitle).toBe("呪術廻戦 0");
  });

  it("keeps manga as manga and dedupes genres", () => {
    const candidate = mapAniListMedia(media[1] as never);
    expect(candidate?.kind).toBe("manga");
    expect(candidate?.genres).toEqual(["Action", "Adventure", "Drama"]);
  });

  it("dedupes repeated genres on the anime", () => {
    const candidate = mapAniListMedia(media[0] as never);
    expect(candidate?.genres).toEqual(["Adventure", "Drama", "Fantasy"]);
  });
});

describe("AniList search", () => {
  it("asks only for the requested kinds and reports the upstream total", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = new AniListAdapter({ userAgent: "omnibus-test" });
    const result = await adapter.search(input, AbortSignal.timeout(2_000));

    expect(result.candidates).toHaveLength(2);
    expect(result.total).toBe(1240);
    expect(result.failure).toBeUndefined();

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(init?.body)) as { variables: { type: string } };
    expect(body.variables.type).toBe("ANIME");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("queries anime and manga separately when both kinds are requested", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = new AniListAdapter({ userAgent: "omnibus-test" });
    await adapter.search({ ...input, kinds: ["anime", "manga"] }, AbortSignal.timeout(2_000));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const types = fetchMock.mock.calls.map((call) => {
      const body = JSON.parse(String((call[1] as RequestInit).body)) as { variables: { type: string } };
      return body.variables.type;
    });
    expect(types).toEqual(["ANIME", "MANGA"]);
  });

  it("returns a typed failure instead of throwing when the source is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));

    const adapter = new AniListAdapter({ userAgent: "omnibus-test" });
    const result = await adapter.search(input, AbortSignal.timeout(2_000));

    expect(result.candidates).toEqual([]);
    expect(result.failure).toBe("error");
  });
});

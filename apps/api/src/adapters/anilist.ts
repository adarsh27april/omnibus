import type { TitleCandidate, TitleKind } from "../shared";
import { failureFrom, postJson } from "./http";
import {
  clean,
  cleanArray,
  cleanCountries,
  nonNegativeInt,
  positiveInt,
  rating10,
  safeUrl,
  stripHtml,
  toYear,
} from "./normalise";
import {
  intersectKinds,
  type AdapterOptions,
  type AdapterResult,
  type SearchInput,
  type SourceAdapter,
} from "./types";

const ENDPOINT = "https://graphql.anilist.co";

const MEDIA_FIELDS = `
  id
  type
  title { romaji english native }
  startDate { year }
  coverImage { extraLarge large }
  description(asHtml: false)
  countryOfOrigin
  genres
  duration
  episodes
  averageScore
  popularity
`;

const SEARCH_QUERY = `query ($search: String, $type: MediaType, $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { total }
    media(search: $search, type: $type, isAdult: false, sort: SEARCH_MATCH) {
      ${MEDIA_FIELDS}
    }
  }
}`;

const GET_QUERY = `query ($id: Int) { Media(id: $id) { ${MEDIA_FIELDS} } }`;

export interface AniListMedia {
  id?: number;
  type?: string;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  startDate?: { year?: number | null } | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  description?: string | null;
  countryOfOrigin?: string | null;
  genres?: string[] | null;
  duration?: number | null;
  episodes?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
}

interface AniListPage {
  data?: {
    Page?: {
      pageInfo?: { total?: number | null } | null;
      media?: (AniListMedia | null)[] | null;
    } | null;
    Media?: AniListMedia | null;
  };
  errors?: { message?: string }[];
}

export function mapAniListMedia(media: AniListMedia): TitleCandidate | null {
  // English is the display title; romaji and native are fallbacks for entries AniList has not
  // translated. The native title is always kept separately in `originalTitle`. When the English
  // and romaji titles differ only by case, romaji keeps the nicer casing ("Jujutsu Kaisen 0"
  // instead of AniList's "JUJUTSU KAISEN 0").
  const english = clean(media.title?.english);
  const romaji = clean(media.title?.romaji);
  const native = clean(media.title?.native);
  const title =
    english && romaji && english.toLowerCase() === romaji.toLowerCase()
      ? romaji
      : (english ?? romaji ?? native);
  if (!title || typeof media.id !== "number") return null;

  const kind: TitleKind = media.type === "MANGA" ? "manga" : "anime";

  return {
    source: "anilist",
    externalId: String(media.id),
    kind,
    title,
    originalTitle: clean(media.title?.native) ?? null,
    year: toYear(media.startDate?.year) ?? null,
    posterUrl: safeUrl(media.coverImage?.extraLarge) ?? safeUrl(media.coverImage?.large) ?? null,
    overview: stripHtml(media.description) ?? null,
    originalLanguage: null,
    countries: cleanCountries(media.countryOfOrigin ? [media.countryOfOrigin] : []),
    genres: cleanArray(media.genres).slice(0, 8),
    platforms: [],
    runtimeMinutes: positiveInt(media.duration) ?? null,
    episodes: positiveInt(media.episodes) ?? null,
    totalPages: null,
    externalRating: rating10(media.averageScore, 100) ?? null,
    popularity: typeof media.popularity === "number" ? media.popularity : null,
  };
}

export class AniListAdapter implements SourceAdapter {
  readonly id = "anilist";
  readonly kinds = ["anime", "manga"] as const;
  readonly enabled = true;

  constructor(private readonly options: AdapterOptions) {}

  async search(input: SearchInput, signal: AbortSignal): Promise<AdapterResult> {
    const kinds = intersectKinds(this.kinds, input.kinds);
    if (kinds.length === 0) return { candidates: [] };

    try {
      // AniList filters one media type per query, so anime + manga needs two calls.
      const types = kinds.map((kind) => (kind === "manga" ? "MANGA" : "ANIME"));
      const pages = await Promise.all(
        types.map((type) =>
          postJson<AniListPage>(
            ENDPOINT,
            {
              query: SEARCH_QUERY,
              variables: {
                search: input.query,
                type,
                page: input.page,
                perPage: input.limit,
              },
            },
            { signal, userAgent: this.options.userAgent },
          ),
        ),
      );

      const candidates = pages
        .flatMap((payload) => payload.data?.Page?.media ?? [])
        .map((item) => (item ? mapAniListMedia(item) : null))
        .filter((item): item is TitleCandidate => item !== null);

      const totals = pages
        .map((payload) => nonNegativeInt(payload.data?.Page?.pageInfo?.total))
        .filter((value): value is number => value !== undefined);

      return {
        candidates,
        total: totals.length === pages.length ? totals.reduce((sum, value) => sum + value, 0) : undefined,
      };
    } catch (error) {
      return { candidates: [], ...failureFrom(error) };
    }
  }

  async get(externalId: string, signal: AbortSignal): Promise<TitleCandidate | null> {
    const id = Number.parseInt(externalId, 10);
    if (!Number.isFinite(id)) return null;

    const payload = await postJson<AniListPage>(
      ENDPOINT,
      { query: GET_QUERY, variables: { id } },
      { signal, userAgent: this.options.userAgent },
    );

    const media = payload.data?.Media;
    return media ? mapAniListMedia(media) : null;
  }
}

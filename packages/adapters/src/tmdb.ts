import type { WorkCandidate, WorkKind } from "@omnibus/shared";
import { failureFrom, getJson } from "./http";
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
  yearFromDate,
} from "./normalise";
import {
  intersectKinds,
  type AdapterOptions,
  type AdapterResult,
  type SearchInput,
  type SourceAdapter,
} from "./types";

const ENDPOINT = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

/** Movie and TV genre ids overlap; the TV-specific names win where they differ. */
const GENRES: Record<number, string> = {
  12: "Adventure",
  14: "Fantasy",
  16: "Animation",
  18: "Drama",
  27: "Horror",
  28: "Action",
  35: "Comedy",
  36: "History",
  37: "Western",
  53: "Thriller",
  80: "Crime",
  99: "Documentary",
  878: "Science Fiction",
  9648: "Mystery",
  10402: "Music",
  10749: "Romance",
  10751: "Family",
  10752: "War",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
  10770: "TV Movie",
};

export interface TmdbItem {
  id?: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  original_language?: string;
  origin_country?: string[];
  vote_average?: number;
  popularity?: number;
  genre_ids?: number[];
  number_of_episodes?: number;
  runtime?: number;
  episode_run_time?: number[];
}

interface TmdbSearchResponse {
  page?: number;
  total_results?: number;
  results?: (TmdbItem | null)[];
}

export function mapTmdbItem(item: TmdbItem): WorkCandidate | null {
  const isSeries = item.media_type === "tv" || (item.media_type === undefined && item.name);
  const isMovie = item.media_type === "movie" || (item.media_type === undefined && item.title);
  if (!isSeries && !isMovie) return null;

  const title = clean(isSeries ? item.name : item.title);
  if (!title || typeof item.id !== "number") return null;

  const kind: WorkKind = isSeries ? "series" : "movie";
  const posterPath = clean(item.poster_path);
  const backdropPath = clean(item.backdrop_path);
  const runtime = positiveInt(item.runtime) ?? positiveInt(item.episode_run_time?.[0]);

  return {
    source: "tmdb",
    externalId: String(item.id),
    kind,
    title,
    originalTitle: clean(isSeries ? item.original_name : item.original_title) ?? null,
    year: yearFromDate(isSeries ? item.first_air_date : item.release_date) ?? null,
    posterUrl: posterPath ? (safeUrl(`${IMAGE_BASE}${posterPath}`) ?? null) : null,
    overview: stripHtml(item.overview) ?? null,
    originalLanguage: clean(item.original_language) ?? null,
    countries: cleanCountries(item.origin_country),
    genres: cleanArray(
      (item.genre_ids ?? []).map((id) => GENRES[id]).filter((name) => name !== undefined),
    ).slice(0, 8),
    platforms: [],
    runtimeMinutes: runtime ?? null,
    episodes: positiveInt(item.number_of_episodes) ?? null,
    totalPages: null,
    externalRating: rating10(item.vote_average) ?? null,
    popularity: typeof item.popularity === "number" ? item.popularity : null,
  };
}

export class TmdbAdapter implements SourceAdapter {
  readonly id = "tmdb";
  readonly kinds = ["movie", "series"] as const;
  readonly enabled: boolean;
  private readonly apiKey: string | undefined;

  constructor(private readonly options: AdapterOptions) {
    this.apiKey = options.tmdbApiKey;
    this.enabled = Boolean(this.apiKey);
  }

  async search(input: SearchInput, signal: AbortSignal): Promise<AdapterResult> {
    if (!this.enabled) return { candidates: [], failure: "disabled", error: "TMDB_API_KEY not set" };
    if (intersectKinds(this.kinds, input.kinds).length === 0) return { candidates: [] };

    const url = new URL(`${ENDPOINT}/search/multi`);
    url.searchParams.set("api_key", this.apiKey ?? "");
    url.searchParams.set("query", input.query);
    url.searchParams.set("page", String(input.page));
    url.searchParams.set("include_adult", "false");
    url.searchParams.set("language", "en-US");

    try {
      const payload = await getJson<TmdbSearchResponse>(url.toString(), {
        signal,
        userAgent: this.options.userAgent,
      });
      const items = payload.results ?? [];
      const wanted = intersectKinds(this.kinds, input.kinds);
      const candidates = items
        .map((item) => (item ? mapTmdbItem(item) : null))
        .filter(
          (item): item is WorkCandidate => item !== null && wanted.includes(item.kind),
        );

      return { candidates, total: nonNegativeInt(payload.total_results) };
    } catch (error) {
      return { candidates: [], ...failureFrom(error) };
    }
  }

  async get(externalId: string, signal: AbortSignal): Promise<WorkCandidate | null> {
    if (!this.enabled) return null;
    const id = Number.parseInt(externalId, 10);
    if (!Number.isFinite(id)) return null;

    for (const path of ["movie", "tv"]) {
      try {
        const payload = await getJson<TmdbItem>(
          `${ENDPOINT}/${path}/${id}?api_key=${encodeURIComponent(this.apiKey ?? "")}`,
          { signal, userAgent: this.options.userAgent },
        );
        const candidate = mapTmdbItem({ ...payload, media_type: path === "tv" ? "tv" : "movie" });
        if (candidate) return candidate;
      } catch {
        continue;
      }
    }
    return null;
  }
}

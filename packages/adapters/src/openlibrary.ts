import type { WorkCandidate } from "@omnibus/shared";
import { failureFrom, getJson } from "./http";
import {
  clean,
  cleanArray,
  nonNegativeInt,
  positiveInt,
  safeUrl,
  stripHtml,
  toYear,
} from "./normalise";
import type {
  AdapterOptions,
  AdapterResult,
  SearchInput,
  SourceAdapter,
} from "./types";

const ENDPOINT = "https://openlibrary.org/search.json";
const FIELDS = [
  "key",
  "title",
  "first_publish_year",
  "cover_i",
  "first_sentence",
  "language",
  "subject",
  "number_of_pages_median",
  "edition_count",
].join(",");

export interface OpenLibraryDoc {
  key?: string;
  title?: string;
  first_publish_year?: number;
  cover_i?: number;
  first_sentence?: string[] | string;
  language?: string[] | string;
  subject?: string[];
  number_of_pages_median?: number;
  edition_count?: number;
}

interface OpenLibraryResponse {
  numFound?: number;
  docs?: (OpenLibraryDoc | null)[];
}

function firstOf(value: string[] | string | undefined): string | undefined {
  if (Array.isArray(value)) return clean(value[0]);
  return clean(value);
}

/** `subject` is noisy: it holds people, places and marketing copy as well as genres. */
function pickSubjects(subjects: readonly string[] | undefined): string[] {
  const usable = (subjects ?? []).filter((subject) => {
    const text = clean(subject);
    return text !== undefined && text.length <= 40 && !/^\d{3,4}$/.test(text);
  });
  return cleanArray(usable).slice(0, 8);
}

export function mapOpenLibraryDoc(doc: OpenLibraryDoc): WorkCandidate | null {
  const title = clean(doc.title);
  const key = clean(doc.key);
  if (!title || !key) return null;

  return {
    source: "openlibrary",
    externalId: key,
    kind: "book",
    title,
    originalTitle: null,
    year: toYear(doc.first_publish_year) ?? null,
    posterUrl:
      doc.cover_i !== undefined
        ? (safeUrl(`https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`) ?? null)
        : null,
    overview: stripHtml(firstOf(doc.first_sentence)) ?? null,
    originalLanguage: firstOf(doc.language) ?? null,
    countries: [],
    genres: pickSubjects(doc.subject),
    platforms: [],
    runtimeMinutes: null,
    episodes: null,
    totalPages: positiveInt(doc.number_of_pages_median) ?? null,
    externalRating: null,
    popularity: positiveInt(doc.edition_count) ?? null,
  };
}

export class OpenLibraryAdapter implements SourceAdapter {
  readonly id = "openlibrary";
  readonly kinds = ["book"] as const;
  readonly enabled = true;

  constructor(private readonly options: AdapterOptions) {}

  async search(input: SearchInput, signal: AbortSignal): Promise<AdapterResult> {
    if (!input.kinds.includes("book")) return { candidates: [] };

    const url = new URL(ENDPOINT);
    url.searchParams.set("q", input.query);
    url.searchParams.set("page", String(input.page));
    url.searchParams.set("limit", String(Math.min(input.limit, 100)));
    url.searchParams.set("fields", FIELDS);

    try {
      const payload = await getJson<OpenLibraryResponse>(url.toString(), {
        signal,
        userAgent: this.options.userAgent,
      });
      const docs = payload.docs ?? [];
      const candidates = docs
        .map((doc) => (doc ? mapOpenLibraryDoc(doc) : null))
        .filter((item): item is WorkCandidate => item !== null);

      return { candidates, total: nonNegativeInt(payload.numFound) };
    } catch (error) {
      return { candidates: [], ...failureFrom(error) };
    }
  }

  async get(externalId: string, signal: AbortSignal): Promise<WorkCandidate | null> {
    const key = externalId.startsWith("/") ? externalId : `/works/${externalId}`;
    const payload = await getJson<OpenLibraryDoc>(
      `https://openlibrary.org${key}.json`,
      { signal, userAgent: this.options.userAgent },
    );
    return mapOpenLibraryDoc({ ...payload, key });
  }
}

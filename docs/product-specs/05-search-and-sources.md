# 05 — Search and Sources

Companion to `docs/product-plan/03-source-adapters.md` and
`docs/product-architecture/03-source-adapters.md`. This is the behaviour contract for search.

## Adapter interface

Every source implements the same interface. The rest of the app never imports a source-specific
type.

```ts
export type WorkKind = "movie" | "series" | "anime" | "book" | "manga";

export interface WorkCandidate {
  source: string;
  externalId: string;
  kind: WorkKind;
  title: string;
  originalTitle?: string;
  year?: number;
  posterUrl?: string;
  overview?: string;
  originalLanguage?: string;
  countries: string[];
  genres: string[];
  platforms: string[];
  runtimeMinutes?: number;
  episodes?: number;
  totalPages?: number;
  externalRating?: number;
  popularity?: number;
  raw?: unknown;
}

export interface SourceAdapter {
  readonly id: string;
  readonly kinds: readonly WorkKind[];
  search(input: SearchInput, signal: AbortSignal): Promise<WorkCandidate[]>;
  get(externalId: string, signal: AbortSignal): Promise<WorkCandidate | null>;
}

export interface SearchInput {
  query: string;
  kinds: WorkKind[];
  countries: string[];
  genres: string[];
  yearFrom?: number;
  yearTo?: number;
  limit: number;
  page: number;
}
```

Rules:

- Adapters return **normalised** candidates, never raw upstream payloads.
- Adapters never write to the database.
- Adapters never throw for expected upstream failures; return a typed failure the service can
  report.
- Every adapter receives an `AbortSignal` and must respect it.

## Source mapping (v1)

| Field | TMDB (`/search/multi`, `/movie`, `/tv`) | AniList (GraphQL `Page.media`) | Open Library (`/search.json`) |
|---|---|---|---|
| `externalId` | `id` | `id` | `key` |
| `kind` | `movie` / `series` | `anime` / `manga` | `book` |
| `title` | `title` / `name` | `title.english` → `title.romaji` → `title.native` | `title` |
| `originalTitle` | `original_title` / `original_name` | `title.native` | — |
| `year` | release/first-air year | `startDate.year` | `first_publish_year` |
| `posterUrl` | `poster_path` → image base | `coverImage.large` | `cover_i` → covers API |
| `overview` | `overview` | `description` | `first_sentence` (optional) |
| `originalLanguage` | `original_language` | — | `language` |
| `countries` | `origin_country` | `countryOfOrigin` | — |
| `genres` | `genre_ids` → names | `genres` | `subject` (filtered) |
| `platforms` | `networks` / provider | — | — |
| `runtimeMinutes` | `runtime` / episode runtime | `duration` | — |
| `episodes` | `number_of_episodes` | `episodes` | — |
| `totalPages` | — | — | `number_of_pages_median` |
| `externalRating` | `vote_average` (0–10) | `averageScore` ÷ 10 | — |
| `popularity` | `popularity` | `popularity` | `edition_count` |

Normalisation rules:

- Trim whitespace, collapse internal runs, keep original casing.
- AniList titles are shown in English when available, then romaji, then native. The native title is
  always kept in `originalTitle`, and stored works can be refreshed with `pnpm db:backfill-anilist`.
- Lowercase country codes to ISO 3166-1 alpha-2; uppercase for display.
- Deduplicate arrays and drop empty strings.
- Ratings are always 0–10; AniList's 0–100 is divided by 10.
- `year` is an integer or undefined, never a string.

## Fan-out

```mermaid
sequenceDiagram
  participant S as SearchService
  participant C as Cache
  participant T as TMDB
  participant A as AniList
  participant O as OpenLibrary

  S->>C: get(cacheKey)
  alt hit
    C-->>S: cached candidates
  else miss
    par parallel, 2s timeout each
      S->>T: search
    and
      S->>A: search
    and
      S->>O: search
    end
    S->>S: normalise + merge + rank
    S->>C: set(cacheKey, ttl)
  end
  S-->>S: results + source status
```

- Only adapters whose `kinds` intersect the requested kinds run.
- Each source gets a 2-second timeout; the overall request budget is 3 seconds.
- Partial results are returned with `partial: true`.
- If **all** sources fail, return `503 source_unavailable`.
- One retry only for idempotent GETs on network errors, with jitter. Never retry a 4xx.

## Cache

| Key | Value | TTL |
|---|---|---|
| `search:v1:{sha256(query+filters+page)}` | serialised candidates + source status | 5 minutes |
| `work:v1:{source}:{externalId}` | normalised work | 24 hours |
| `filters:v1` | facet values | 1 hour |

- Redis is a cache, never a source of truth.
- Cache failures degrade to live calls, not errors.
- Do not cache empty results for more than 60 seconds.
- Include a schema version in the key so a normalisation change invalidates old entries.

## Ranking

Ranking is deterministic and explainable:

1. Exact title match (case-insensitive) first.
2. Prefix match next.
3. Token overlap / trigram similarity.
4. Popularity as a tiebreaker, normalised per source.
5. Stable tiebreak by source priority (`tmdb`, `anilist`, `openlibrary`) then `externalId`.

The UI must not depend on cross-source score comparability. Show source badges.

## Dedupe

- Within a response, dedupe by `(source, externalId)`.
- Cross-source duplicates (same film on TMDB and AniList) are **not** merged in v1. They appear as
  separate results with source badges. The plan explicitly defers merging.
- When an entry is added, the work is upserted by `(source, externalId)`.

## Failure modes

| Failure | Behaviour |
|---|---|
| One source times out | Return others, `partial: true`, source status `timeout` |
| One source 429 | Return others, status `rate_limited`, back off |
| One source 5xx | Return others, status `error` |
| One source not configured | Report status `disabled`; not a partial result |
| All sources fail | `503 source_unavailable` (a disabled-only request returns an empty 200) |
| Redis down | Skip cache, call sources |
| Invalid upstream payload | Drop that item, log a warning, never 500 |
| Query too short | `400 validation_failed` (min 1 non-space char) |

## Source rate limits and etiquette

| Source | Limit | Notes |
|---|---|---|
| TMDB | ~50 req/s (varies) | Attribution required; cache aggressively |
| AniList | 90 req/min (current) | GraphQL; batch fields in one query |
| Open Library | Be polite; no hard published limit | Identify the client with a User-Agent |

- Send a descriptive `User-Agent` with the app name and contact URL.
- Never scrape HTML; use documented APIs only.
- Cache before scaling out.

## Attribution

- TMDB: display the required attribution notice and logo where TMDB data appears.
- AniList: link back to AniList where practical.
- Open Library: credit Open Library / Internet Archive.
- Keep attribution text in one shared component so it cannot drift.

## Acceptance tests

1. A query returns candidates from all three sources.
2. `kinds=anime` only calls AniList.
3. A source timeout yields partial results, not an error.
4. All sources failing yields 503.
5. The same query twice hits the cache the second time.
6. Duplicate `(source, externalId)` results are collapsed.
7. AniList scores are normalised to 0–10.
8. Empty/whitespace query is rejected.
9. Attribution is rendered on every search surface.
10. Adapter fixtures are stored as golden JSON and tested without network.

## Open questions

- Exact cache TTL (5 minutes proposed) versus freshness expectations.
- Whether to merge cross-source duplicates earlier than planned.
- Whether to expose `total` when sources disagree.
- Whether search should include a local database lookup before external fan-out (proposed: yes,
  after v1, to surface already-stored works instantly).

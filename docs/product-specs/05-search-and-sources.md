# 05 — Search and Sources

Companion to `docs/product-plan/03-source-adapters.md` and
`docs/product-architecture/03-source-adapters.md`. This is the behaviour contract for search.

## Adapter interface

Every source implements the same interface. The rest of the app never imports a source-specific
type.

```ts
export type TitleKind = "movie" | "series" | "anime" | "book" | "manga";

export interface TitleCandidate {
  source: string;
  externalId: string;
  kind: TitleKind;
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
  readonly kinds: readonly TitleKind[];
  search(input: SearchInput, signal: AbortSignal): Promise<TitleCandidate[]>;
  get(externalId: string, signal: AbortSignal): Promise<TitleCandidate | null>;
}

export interface SearchInput {
  query: string;
  kinds: TitleKind[];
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
- Adapters never write to the database. The search service owns the write-through upsert.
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
  always kept in `originalTitle`, and stored titles can be refreshed with `pnpm db:backfill-anilist`.
- Lowercase country codes to ISO 3166-1 alpha-2; uppercase for display.
- Deduplicate arrays and drop empty strings.
- Ratings are always 0–10; AniList's 0–100 is divided by 10.
- `year` is an integer or undefined, never a string.

## Fan-out

```mermaid
sequenceDiagram
  participant S as SearchService
  participant T as TMDB
  participant A as AniList
  participant O as OpenLibrary

  par parallel, 2s timeout each
    S->>T: search
  and
    S->>A: search
  and
    S->>O: search
  end
  S->>S: normalise + dedupe
  S->>PG: upsert every candidate (one batch) + facets
  S->>S: filter + rank + attach stored ids
  S-->>S: results + source status
```

- Only adapters whose `kinds` intersect the requested kinds run.
- Each source gets a 2-second timeout; the overall request budget is 3 seconds.
- Partial results are returned with `partial: true`.
- If **all** sources fail, return `503 source_unavailable`.
- Candidates are persisted **before filters**; a title that does not match this request is still
  useful catalog data for a later one.
- One retry only for idempotent GETs on network errors, with jitter. Never retry a 4xx.

### Catalog read and explicit live mode

`GET /api/search` reads the Postgres catalog by default. `mode=live` is the only explicit mode;
omitting it, `mode=`, or `mode=none` all mean the catalog. Any other value is `400`.

| Request | Upstream calls | Response |
|---|---|---|
| no `mode`, `mode=`, or `mode=none` | none | catalog page; `sources: []`, `total` = catalog count |
| `mode=live` | enabled adapters | fresh results, persisted before filters, ledger written |
| catalog read fails | none | `503 catalog_unavailable` |
| live: every source fails | attempted | `503 source_unavailable` |

Titles only enter the catalog through a live search or when someone adds one, so a brand-new query
can return zero rows until a caller asks for `mode=live`. The ledger key is
`sha256(normalised q + sorted filters)`, so case, whitespace and filter order share one row.

### Live access control

`mode=live` requires a signed-in session. Catalog reads stay public.

| Check | Behaviour |
|---|---|
| Missing `sid` cookie | `401 unauthorized` |
| Unknown or expired session | `401 session_expired` |
| 11th live request in the current hour | `429 rate_limited` + `Retry-After` |
| Two identical live requests at once | one fan-out per API instance; both get the same page |

The limit is 10 per user per fixed hour, keyed `search-live:<userId>` in `rate_limits`. A live
request that later fails upstream still counts. The quota check runs after query validation, so an
invalid query returns `400` without spending a unit.

## Response cache and catalog

There is **no response cache**. The Redis cache was removed with ADR-029.

Search does **write through** to the `titles` catalog: every live fetch upserts its candidates in
one batch (`upsertMany`) and refreshes `fetched_at` / `last_seen_at`. This is storage, not caching:
rows are durable and survive the response. A failed write is logged as `catalog_write_failed` and
the live results are still returned.

The **read** path is the catalog by default (ADR-032, narrowed by ADR-033): the service queries
`titles` with trigram matching + the requested filters and paginates in SQL. Providers run only for
an explicit `mode=live`. The `search_queries` ledger records each live fetch (count, sources,
timestamp) for audit and a future prune; it no longer decides whether to fetch. A catalog read
failure returns `503 catalog_unavailable` instead of silently spending provider quota.

If a response cache returns later, it must stay a cache: never a source of truth, failures degrade
to live calls, empty results are short-lived, and the key carries a schema version.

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
- When an entry is added, the title is upserted by `(source, externalId)`.

## Failure modes

| Failure | Behaviour |
|---|---|
| One source times out | Return others, `partial: true`, source status `timeout` |
| One source 429 | Return others, status `rate_limited`, back off |
| One source 5xx | Return others, status `error` |
| One source not configured | Report status `disabled`; not a partial result |
| All sources fail | `503 source_unavailable` (a disabled-only request returns an empty 200) |
| Database down | Default search returns `503 catalog_unavailable`; `mode=live` still answers from adapters, but the catalog write and stored-ID annotation fail, so ids are omitted |
| Invalid upstream payload | Drop that item, log a warning, never 500 |
| Query too short | `400 validation_failed` (min 1 non-space char) |
| Live without a session | `401 unauthorized` / `session_expired` |
| Live quota exhausted | `429 rate_limited` with `Retry-After` |

## Source rate limits and etiquette

| Source | Limit | Notes |
|---|---|---|
| TMDB | ~50 req/s (varies) | Attribution required; cache aggressively |
| AniList | 90 req/min (current) | GraphQL; batch fields in one query |
| Open Library | Be polite; no hard published limit | Identify the client with a User-Agent |

- Send a descriptive `User-Agent` with the app name and contact URL.
- Never scrape HTML; use documented APIs only.
- Grow catalog coverage before adding a search engine or bulk seeds.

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
5. The same query twice persists one row per `(source, externalId)`; the upsert is idempotent.
6. Without `mode`, search reads only the catalog, returns `sources: []`, and makes **zero**
   upstream calls. `mode=live` calls the sources and persists what they return.
7. Duplicate `(source, externalId)` results are collapsed.
8. AniList scores are normalised to 0–10.
9. Empty/whitespace query is rejected.
10. Attribution is rendered on every search surface.
11. Adapter fixtures are stored as golden JSON and tested without network.
12. `mode=live` without a session is `401`; the 11th live request in an hour is `429` with
    `Retry-After`; identical concurrent live requests call the adapters once.

## Open questions

- When the `search_queries` prune job lands (180 days proposed) and whether it runs in the API or a
  worker.
- Whether to merge cross-source duplicates earlier than planned.
- Whether to expose `total` when sources disagree.
- Cross-instance single-flight: the lock is per API instance today (ADR-034); a shared lock is
  deferred.

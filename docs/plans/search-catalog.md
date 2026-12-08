# Search catalog — persist source results, search the DB first

**Status:** draft for review · **Scope:** search only (M2 area) · **Date:** 2026-12-07
**Related:** `docs/product-specs/05-search-and-sources.md`, `docs/product-specs/db/schema.sql`,
`docs/product-specs/openapi.yaml`, ADR-005 (search ranking), ADR-010 (cache).

This is an implementation plan, not a spec. Once the open decisions in §13 are settled, the
chosen behaviour moves into `05-search-and-sources.md` + `openapi.yaml`, and this file becomes the
delivery checklist.

---

## 1. Goal

Every title we ever show from TMDB, AniList or Open Library should be written to Postgres once,
so a later search can answer from our own database and only call upstream when it has to.

Why:

- **Fewer upstream calls.** Repeat searches (the common case) stop costing TMDB/AniList quota.
- **Speed.** A Postgres hit is ~5–20 ms; the fan-out budget today is 3 s.
- **Resilience.** A source outage degrades to "results may be older", not an empty page.
- **Foundation.** Filters, Wrapped, recommendations and offline-ish browsing all need a local
  catalog anyway.

### Non-goals (this plan)

- Cross-source merging ("Dune" from TMDB and AniList as one work). Still deferred.
- Background crawling of whole sources. We only store what a search actually returned.
- Changing the adapter interface or ranking rules beyond what DB-first needs.
- Local-first/SQLite mode (ADR-011).

### How it fits together

**Figure 1 — request flow: catalog first, live only when needed.**

```mermaid
flowchart TD
  U["User searches"] --> API["GET /api/search"]
  API --> CAT["Catalog search<br/>(Postgres works)"]
  CAT --> Q{"matches >= 5?"}
  Q -- "yes" --> STALE{"ledger stale?"}
  STALE -- "no" --> END1["Return catalog page<br/>no live button"]
  STALE -- "yes" --> DB2["Return catalog page<br/>Fetch live button"]
  Q -- "no" --> FRESH{"fetched within TTL?"}
  FRESH -- "yes" --> DB3["Return catalog page<br/>Fetch live button"]
  FRESH -- "no" --> LIVE["Live fan-out"]
  DB2 --> BTN{"User clicks<br/>Fetch live"}
  DB3 --> BTN
  BTN -- "yes" --> POST["POST /api/search/live"]
  POST --> LIVE
  LIVE --> SRC["TMDB · AniList · Open Library"]
  SRC --> UP["Upsert works + search_queries"]
  UP --> MERGE["Return merged page<br/>newCount"]
```

**Figure 2 — the seams: the same app code, swappable implementations.**

```mermaid
flowchart LR
  C["SearchController"] --> S["SearchService"]
  S --> R["SearchCatalogRepository"]
  S --> F["LiveFetch executor"]
  F --> G["SourceGateway"]
  R --> PG[("Postgres works")]
  G --> SRC["TMDB · AniList · Open Library"]
  R -. "later: same interface" .-> MS[("Meilisearch")]
  F -. "later: same interface" .-> Q[("Queue + worker")]
  G -. "later: same interface" .-> RL[("Shared Redis limiter")]
```

The controller and service never change. Scaling replaces the box behind a seam, not the flow.

---

## 2. What the code does today

| Step | Where | Behaviour |
|---|---|---|
| Parse query | `apps/api/src/shared/search.ts` | `q`, `kinds`, `countries`, `genres`, `yearFrom/To`, `page`, `limit` (max 50) |
| Cache lookup | `search/search.service.ts` | Redis `search:v1:{sha256}` for 5 min (empty 60 s) |
| Fan-out | same | Adapters whose kinds intersect, 2 s each, 3 s budget, `partial` on failure |
| Merge | `search/ranking.ts` | dedupe by `(source, externalId)`, filter, rank by title similarity → popularity → source priority |
| Annotate | `WorksRepository.findStoredIds` | adds `id` only for works already stored — no read from the catalog |
| Persist | **nowhere** | A work is inserted only when the user adds it (`entries.create` → `upsertWork`) |
| Storage | `works` + `work_genres/countries/platforms` | `UNIQUE (source_id, external_id)`; `raw jsonb` exists but is never written |

Relevant facts the plan builds on:

- `works` already has the right key and a trigram index: `works_title_trgm_idx` on `title`,
  `pg_trgm` is enabled in `0001_init.sql`.
- Facets live in child tables and are replaced on every upsert.
- `workCandidateSchema` is `.strict()`, so the HTTP shape cannot grow fields silently.
- Search is public (no `SessionGuard`); the web app calls `GET /api/search` and renders
  `data.results` + `data.sources`.

---

## 3. Data model: one table or three?

### Option A — keep the single `works` table (recommended)

One row per `(source, external_id)`, tagged with `source_id` and `kind`.

| Pros | Cons |
|---|---|
| One search query, one ID space; `user_entries.work_id` already points here | Wide nullable columns mean different things per source (`runtime_min` vs `total_pages` vs `episodes`) |
| `UNIQUE (source_id, external_id)` gives idempotent upserts and dedupe for free | Source-specific fields need `raw jsonb` or a side table |
| Existing trigram index, facet tables and ranking all work unchanged | Cross-source merging would need a later migration |
| Adding a source is a seed row, not a migration | A bad adapter write can pollute rows other sources own |

### Option B — three tables (`tmdb_works`, `anilist_works`, `openlibrary_works`)

| Pros | Cons |
|---|---|
| Each table matches its upstream payload; no nullable spam | `user_entries` needs a polymorphic pointer or a mapping table |
| Easy to truncate/refresh one source | Search needs `UNION ALL` + a shared ranking step, or three round trips |
| | Dedupe, IDs, `/works/{id}`, and every new source become multi-table work |
| | Three upsert paths and three sets of indexes to keep in sync |

### Option C — `works` as the canonical row + `work_sources` link table

`works(id, kind, title, …)` plus `work_sources(work_id, source_id, external_id, raw, fetched_at)`.
This is the shape that eventually allows one work to have several source records (TMDB + AniList).

| Pros | Cons |
|---|---|
| Clean path to cross-source merging and per-source refresh | Migration + backfill now, for a feature that is still deferred |
| Raw payload per source without widening `works` | Every query joins two tables; "which title wins" must be decided |

**Recommendation: Option A now.** It is the existing model, the catalog is still per-source (same
as today's dedupe rule), and nothing in this feature needs merging. Revisit Option C only when
cross-source merging is actually scheduled; the migration is additive and can be done then.

Two small additions to `works`:

- `fetched_at timestamptz` — when the row was last written from a source.
- `last_seen_at timestamptz` — when a source last returned it (drives refresh + pruning).

---

## 4. Proposed storage

### 4.1 Works catalog

```sql
-- 0002_search_catalog.sql
ALTER TABLE works
  ADD COLUMN fetched_at   timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX works_last_seen_idx ON works (last_seen_at DESC);
CREATE INDEX works_original_title_trgm_idx
  ON works USING gin (original_title gin_trgm_ops);
```

Every successful live result is upserted through one batch call:

```ts
upsertWorks(candidates: WorkCandidate[]): Promise<void>
```

- `INSERT … ON CONFLICT (source_id, external_id) DO UPDATE`, setting `fetched_at = now()`,
  `last_seen_at = now()`.
- Facets replaced in bulk (`DELETE … WHERE work_id = ANY($1)` then `INSERT … SELECT unnest`),
  not one transaction per work.
- `raw jsonb` stays empty until adapters expose their payload (separate change); normalized
  fields are what search and cards need today.
- Persistence failures are logged and counted, never fail the search response.

Budget: ≤150 ms p95 to store 60 candidates. If that is missed, move it to the worker queue and
accept eventual consistency.

### 4.2 Query ledger

A "did we already ask the sources this?" record, so a 3-result query does not fan out on every
keystroke or reload. This is **not** a result cache — results still come from `works`.

```sql
CREATE TABLE search_queries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  query_key text NOT NULL UNIQUE,        -- sha256(normalised q + filters + kinds)
  q text NOT NULL,                       -- normalised text, for ops/debug
  filters jsonb NOT NULL,                -- kinds/countries/genres/year, no user id
  result_count integer NOT NULL,         -- results the last live fetch returned
  sources jsonb NOT NULL,                -- SourceReport[] of the last fetch
  fetched_at timestamptz NOT NULL,
  fetch_count integer NOT NULL DEFAULT 1
);

CREATE INDEX search_queries_fetched_idx ON search_queries (fetched_at DESC);
```

- `query_key` is built from the *normalised* query (lowercase, diacritics stripped, punctuation
  collapsed, tokens sorted for filters) — reuse the normaliser in `search/ranking.ts`.
- **No user id, no IP, no session.** This table is coverage data, not analytics. A separate
  analytics event (if wanted) carries no query text.
- Retention: delete rows not fetched in 180 days. `works` rows with no entries and no
  `last_seen_at` in 180 days can be pruned by a later worker job (not v1).

### 4.3 What is *not* stored

- No per-query result lists. The catalog is searched globally by title, so a work stored from
  "dune" is available to "dune part two". This is deliberate: it improves recall and keeps the
  schema small. If exact replay of a query is ever needed, add `search_query_works` then.
- No live HTTP status history beyond the latest `sources` snapshot.

### 4.4 Storage cost

Measured, not guessed: a throwaway 50,000-row table with the real `works` columns, the real
indexes and realistic field sizes (`title` ~30 chars, `overview` ~300 chars, `poster_url` ~60
chars, 3.5 genres and 1 country per work), then read with `pg_total_relation_size`. Values are
linear per row; multiply by your catalog size.

| Component | At 50k works | Per work |
|---|---|---|
| `works` heap | 26 MB | 546 B |
| `works` indexes (pkey, unique, kind/year, popularity, title trigram) | 13 MB | 273 B |
| `work_genres` (3.5 rows/work) | 16 MB | 336 B |
| `work_countries` (1 row/work) | 4.1 MB | 84 B |
| TOAST (overviews stay inline) | ~0 | ~0 |
| **Total, normalised only** | **~59 MB** | **~1.2 KB** |

> Only ~500 B of that ~1.2 KB is text we display (title, original title, overview, poster URL,
> language, ids). The rest is Postgres structure: a ~90 B tuple header/null bitmap/alignment on
> the heap row, the facet rows (each genre/country is its own row with a 24-byte header plus a PK
> and a lookup index), and the `works` indexes — the title trigram index alone is ~150 B/work.
> Structure and indexes are roughly **60%** of the total. So 41M Open Library works is ~56 GB of
> mostly *indexes and row overhead*, not prose.

**Images are not in these numbers.** The adapters store only the poster/backdrop *URL*
(`image.tmdb.org/t/p/w500/...`, AniList `s4.anilist.co`, Open Library `covers.openlibrary.org`) and
the browser fetches the bytes from the provider's CDN — `Cover.tsx` renders `posterUrl` directly
with `loading="lazy"` and an initials fallback. Postgres therefore holds ~60 B/work of image
metadata, not pixels. If we ever self-host or cache covers, that flips the estimate by orders of
magnitude: a w500 poster is ~30–80 KB and a backdrop ~200–500 KB, so 1.4M works is ~40–110 GB of
posters and ~300–700 GB of backdrops. Two consequences to note: hotlinking makes the app depend on
each provider's CDN staying reachable, and if the web app ever gets its own strict `img-src` CSP,
those image hosts must be allow-listed (the API's helmet CSP does not cover the web page).

- The proposed `original_title` trigram index and `last_seen_at` index add ~0.16 KB/work →
  budget **~1.35 KB/work**.
- Storing the upstream payload in `works.raw` (a ~1.5 KB JSON object) took the same probe from
  39 MB to 101 MB for the works table alone: **~2.4 KB/work all-in**, and real TMDB/AniList/Open
  Library payloads (2–6 KB) push that to **~3–6 KB/work**.

Scenario totals (normalised → with `raw`):

| Scenario | Works | Normalised | + raw jsonb |
|---|---|---|---|
| Searched-only, ~150k new works/year for 3 years | 0.5 M | ~0.7 GB | ~1.2 GB |
| Warm-up job: top titles across video + anime | 0.3 M | ~0.4 GB | ~0.75 GB |
| Full TMDB + AniList mirror | ~1.4 M | ~1.9 GB | ~3.4 GB |
| **Everything, including all Open Library works** | **~41 M** | **~56 GB** | **~100 GB** |

The `search_queries` ledger is a rounding error: ~0.5 KB/row, so ~2,000 new query keys/day over a
180-day window is **~0.2 GB steady**. `user_entries` and `users` are smaller still.

Operational overhead to plan for on top of the table numbers:

- **Bulk load / WAL:** a full mirror generates roughly 1–2× the table size in WAL while loading;
  use `COPY` (and `wal_level=minimal` where possible) rather than row-by-row upserts.
- **Bloat:** the upsert path rewrites rows and replaces facets (delete + insert), so budget
  **+20–30%** steady state and keep autovacuum aggressive on `works`.
- **Backups:** at least 1× the database size again.

**Recommendations**

1. Store the normalised fields only by default. **Do not put `raw` in `works`** — it doubles the
   hot table for a payload search never reads. If raw is needed for re-normalisation, put it in a
   separate `work_payloads` table (so `works` stays small and cache-friendly) or in object storage
   keyed by `(source, external_id)`.
2. Add the `original_title` trigram index only if we actually search original titles; it is ~12% of
   the works index budget.
3. **Never mirror all of Open Library.** 40M+ works is ~56 GB before raw. Store only works a search
   returned, a user added, or a curated warm-up job pulled.
4. The searched-only path (this plan's default) is small: even a busy year is a few hundred MB. The
   size question only becomes real if a full-mirror job is added later.

These figures come from a local probe with synthetic titles; GIN trigram growth is roughly linear
but can bend upward at very high cardinality, so treat the 40M row as a lower bound. Re-measure
against a real dump before committing to a hosting tier.

### 4.5 Data contract: what we keep

Storage is dominated by **how many titles** we keep, not by which fields — a field is bytes, a
mirror is gigabytes. Still, decide the fields once so adapters stop being a superset of whatever
the upstream API returns.

**Rule.** Keep a field only if one of these is true:

1. a current screen renders it,
2. a current filter, sort or ranking reads it,
3. a **scheduled** future feature reads it (Wrapped, detail page, "where to watch").

Everything else is dropped at the adapter boundary. Fields go into real columns when they are
filtered/sorted/joined; display-only future fields can sit in a curated `work_attributes jsonb`
(never the full upstream payload).

#### Tier 1 — rendered now (keep)

| Field | Where it is used |
|---|---|
| `source`, `external_id` | source badge, dedupe key, upsert |
| `kind` | card chip, medium filters |
| `title`, `original_title` | card, search fallback |
| `year` | meta line, year filters |
| `poster_url` | cover (URL only; bytes stay on the provider CDN) |
| `overview` | Discover result card, future detail page |
| `runtime_minutes`, `episodes`, `total_pages` | length line, progress |
| `external_rating`, `popularity` | score display, ranking |
| `genres`, `countries`, `original_language` | filters (country is stored but hidden in the UI for now) |
| `backdrop_url` | cheap; detail-page hero when it exists |

These are already in `works` / `WorkCandidate`. Nothing to add.

#### Tier 2 — future features (keep small, add when scheduled)

| Field | Feature it unlocks |
|---|---|
| `release_date` (full date, not just year) | Wrapped "released this year", date filters, sorting |
| `status` (`airing` / `ended` / `cancelled`) | "Airing" badge, Continue view, series progress |
| `seasons`, `volumes` | series/manga progress and Wrapped |
| `authors` / `studios` (creator facet) | top creators in Wrapped, detail page, person search |
| `rating_count`, `favourites` | better ranking than raw popularity |
| `is_adult` | content filter |
| `external_ids` (imdb / mal / goodreads) | cross-source linking later |

**Wrapped audit:** almost everything Wrapped needs is already stored — `user_entries.status`,
`started_at`, `finished_at`, `rating`, `progress`, `is_favorite`, plus `genres`, `runtime_minutes`,
`episodes`, `total_pages` on the work. Only **creator** and **release_date** are missing. So
Wrapped does not justify archiving payloads; it justifies two small columns.

#### Tier 3 — drop at the adapter

| Source | Ignore |
|---|---|
| TMDB | credits/cast/crew, keywords, images gallery, videos, budget, revenue, production companies, alternative titles |
| AniList | characters, staff, relations, recommendations, tags, trailer, external links |
| Open Library | editions list, table of contents, IA identifiers, subject dumps, full search dumps |
| All | the full upstream `raw` payload (see §4.4) |

#### Per-source extraction

| Source | Now | Add with the feature |
|---|---|---|
| TMDB | title, original title, year, overview, poster/backdrop, runtime, episodes, score, popularity, genres, countries, language | `release_date`, `status`, `seasons`, `vote_count` |
| AniList | title, original title, year, description, cover, episodes, duration, score, popularity, genres, language | `format`, `status`, `volumes`/`chapters`, `favourites`, `startDate`/`endDate`, `studios` |
| Open Library | title, subtitle as original title, year, description, cover, pages, rating, subjects, language | `release_date`, `authors`, `edition_count`, `ratings_count` |

**Storage effect.** Tier 2 is under ~100 B/work — noise next to the ~1.2 KB base. It changes
nothing about the 40M-book problem, which is a title-count problem: store only works a search
returned, a user added, or a curated warm-up job pulled (§4.4 rec. 3).

### 4.6 Retention: catalog, not a 1-month cache

Postgres should hold the **catalog** — durable rows we keep and refresh — not a TTL cache we evict.
Three stores with three different jobs:

| Store | Job | TTL / eviction |
|---|---|---|
| Redis | hot query responses, locks, rate-limit counters | minutes; disposable, loss is harmless |
| Postgres `works` | durable metadata for every title we have seen | **no age-based TTL**; refresh in place |
| Postgres `search_queries` | "did we already ask the sources this?" | 180 days, then delete |

**Why not delete works after a month.** The entire point of DB-first search is accumulated
coverage. A title stored three months ago is still a valid, instant result; deleting it throws away
the quota that fetched it and guarantees a future re-fetch. At ~1.2 KB/work, a million titles is
~1.2 GB — cheap next to the upstream calls and latency you would spend re-acquiring them. Age is
the wrong axis: a 2019 film does not become less valid in 2027.

**Refresh, don't evict.** `fetched_at` drives staleness; `last_seen_at` tracks when a search last
returned the row. Stale rows are served immediately and refreshed asynchronously
(stale-while-revalidate, §5.5). Eviction would create miss storms for exactly the popular titles
you most want cached.

**The only reasons to delete a work:**

1. **Upstream says it is gone** — a detail fetch returns 404/410. Mark `is_available = false`,
   keep the row if any `user_entries` reference it (so lists do not break), and hard-delete after
   ~90 days if nothing references it.
2. **Merged or duplicate** upstream ID — repoint entries, then delete.
3. **Moderation** — adult/blocked content, delete immediately.

If storage ever becomes a real constraint (it is not below a few million rows), prune by **value**,
not age: rows with no `user_entries`, no search appearance in 12 months, and no popularity/poster.
That is an optional worker job, not a default policy.

---

## 5. Search algorithm

Two modes, one endpoint shape:

- **catalog** — read `works` only.
- **live** — fan out to adapters, upsert results, return them.

`auto` (the default) picks one on the server; `live` is an explicit user action.

```
auto:
  dbHits = catalog.search(q, filters, page, limit)
  ledger = search_queries[query_key]

  if dbHits.count >= AUTO_LIVE_MIN (5)            -> return catalog(dbHits)
  if ledger exists and fresh(ledger.fetched_at)    -> return catalog(dbHits)
  else                                             -> live()

live:
  run adapters (existing timeout/budget/partial logic)
  upsert every candidate that passed filters
  record/refresh the ledger row
  dedupe against stored ids; return the page
```

### 5.1 Deciding to go live

| DB matches for the query | Ledger | Result |
|---|---|---|
| ≥ 5 | any | Catalog. `canFetchLive: true` if the ledger is stale. |
| < 5 | never fetched | Live, automatically (page 1). |
| < 5 | fetched < 24 h ago | Catalog, `canFetchLive: true`. No second upstream call. |
| < 5 | fetched ≥ 24 h ago | Live, automatically. |
| 0 | any | Live if the ledger is stale/absent; otherwise catalog-empty + `canFetchLive: true`. |

`AUTO_LIVE_MIN = 5` is a starting value; make it config (`SEARCH_AUTO_LIVE_MIN`) so it can be
tuned without a deploy. Freshness TTL is per source-class in §13.2.

**Known sharp edge.** A count threshold can hide a better match: the DB may hold five loose
trigram hits while TMDB has the exact film. Two mitigations, both cheap:

1. Always expose `canFetchLive` at the end of the catalog results (the user-fetched button).
2. *(Proposed)* Also go live when no catalog hit is an exact or prefix title match. This costs one
   fan-out for weak queries and protects the common "search the exact name" case.

This is decision Q1.

### 5.2 Catalog query

```sql
SELECT …, similarity(w.title, $q) AS sim
FROM works w
WHERE (w.title % $q OR w.original_title % $q OR w.title ILIKE $q || '%')
  AND ($kinds::text[]  IS NULL OR w.kind = ANY($kinds))
  AND ($year_from IS NULL OR w.year >= $year_from)
  AND ($year_to   IS NULL OR w.year <= $year_to)
  AND (-- countries/genres via EXISTS on the facet tables, as entries list does)
ORDER BY sim DESC, w.popularity DESC NULLS LAST, w.last_seen_at DESC, w.id DESC
LIMIT $limit + 1 OFFSET …
```

- Short queries (1–2 chars) skip `%` and use prefix only; trigrams are noisy below 3 chars.
- Re-run the existing `rankCandidates` over the DB rows so ranking stays one implementation
  (exact → prefix → token overlap → popularity → source priority). The SQL above is only a
  candidate generator.
- Cursor pagination: reuse the `entries` cursor approach keyed on `(sim, popularity, id)`; do not
  use OFFSET for deep pages. `sim` is deterministic for a fixed `q`.

### 5.3 Dedupe and "new only"

- Dedupe key is `(source, externalId)`, as today. Live results already stored are *not* returned
  again by the button; they are only refreshed in place.
- The live response carries `newCount` (results not previously stored) so the UI can say
  "12 new" or "nothing new".
- Cross-source duplicates stay separate (ADR-005). Two rows for the same film with different
  source badges is expected behaviour, not a bug.

### 5.4 Concurrency

Two users searching a brand-new query at once must not both fan out. Guard `live()` with a
single-flight key per query (in-process `Map` for one instance, `pg_try_advisory_lock` or Redis
`SET NX` once there are several — see §5.7):

- Lock acquired → run the fetch, write, release in `finally`.
- Lock held → wait up to ~1.5 s for the cache/ledger to appear, then return the catalog with
  `partial: true`. Never stack a second fan-out.

### 5.5 Upstream cost and scaling

All three sources are **free of charge**; the constraint is throughput and etiquette. Verified
limits (Dec 2026):

| Source | Limit | Bulk path | Notes |
|---|---|---|---|
| TMDB | ~40 req/s upper bound, no published hard daily cap; respect `429` | Daily ID exports at `files.tmdb.org/p/exports/` (gzipped NDJSON: id, title, popularity, adult, vote stats) | Attribution required; commercial use needs approval |
| AniList | 90 req/min, **currently degraded to 30 req/min**; burst limiter | Batched GraphQL `Page(perPage: 50)`; no official dump | The tightest limit; `Retry-After` on 429 |
| Open Library | No published hard cap, but slow (often 1–3 s) | Monthly dumps: works ~2.9 GB gz, editions ~9.2 GB gz, all ~12.4 GB | Never in the request path at scale; be polite, send a UA |

**Why per-search fan-out does not scale.** Every search costs one request per relevant source.
AniList at 30/min allows **30 searches/minute** — ~43k/day — and only if *nothing else* calls it.
At 90/min the ceiling is ~130k searches/day. TMDB's 40/s is not the binding constraint; AniList is.
Open Library's latency blows the 3 s budget long before its rate limit does.

**Mirroring is cheap because it happens once.** Pulling the ID + title layer is a batch job, not a
per-user cost:

| Job | Requests / bytes | Time at a polite rate |
|---|---|---|
| TMDB daily ID export | 1 file per type per day | minutes |
| TMDB full detail hydrate (1.4M titles) | 1.4M requests | ~10 h at 40/s, ~39 h at 10/s |
| AniList core mirror (220k titles) | ~4,400 page requests | ~49 min at 90/min, ~2.4 h at 30/min |
| Open Library works dump | 2.9 GB gz | one download + local parse |

**The shape that scales: pull once, serve locally, hydrate lazily, refresh asynchronously.**

1. **Seed the catalog offline** — nightly TMDB ID export, weekly AniList page sweep, an Open
   Library dump import for a curated slice (not all 40M).
2. **Serve every search from Postgres.** Upstream is only for gaps, never on the hot path once
   coverage exists.
3. **Hydrate on demand** — when a title is opened or added, fetch its detail once and upsert. Detail
   calls are a small fraction of listing calls and can sit behind a queue.
4. **Async refresh** — stale rows are served immediately (stale-while-revalidate) and a worker
   re-fetches in the background. No request waits on TMDB/AniList/OL.
5. **Per-source limiters** — one limiter per source; per process now, shared (Redis) once several
   workers exist.
6. **Circuit breaker** — on repeated 429/5xx, stop calling that source for a cooldown, serve the
   catalog, and surface `partial: true`.
7. **Coalesce** — single-flight per query key (§5.4) and dedupe hydration jobs by
   `(source, external_id)`.

**Scaling breakpoints** (rough, for sizing decisions):

| Load | What is enough |
|---|---|
| < 10k searches/day | This plan as written: DB-first + on-demand live |
| 10k–100k/day | Add the queue, bulk seed and shared token buckets; AniList must be near-zero in the request path |
| > 100k/day | No inline live calls at all; async refresh + a dedicated search index (Meilisearch/Typesense) once Postgres p95 > 100 ms |
| > 1M works | Partition `works` by `kind` (or hash) and move faceted search to the index; consider a read replica |

The inversion is the whole point: **a per-user search call gets more expensive as you grow, while a
bulk pull gets cheaper per user.** Spend the quota on the batch layer and keep the live path for
exceptions.

### 5.6 Right-sizing: build the seams now, the scale later

**Short answer: no, do not build for that scale yet.** Current traffic is near zero and a single
Postgres instance will serve the next few years. What matters is that the small version is
*shaped* so the big version is a local change, not a rewrite.

The minimum to ship now (≈ one migration, one repository, one service branch, one endpoint, one
button):

1. **Write-through persistence** — every live search upserts its results (§12 phase 1).
2. **DB-first read** behind `SEARCH_DB_FIRST` — the catalog answers first (§12 phase 2).
3. **"Fetch live" action** + the three UI states (§7, §12 phase 3).

No worker, no queue, no bulk import, no search engine, no replica.

#### The seams that keep later scaling cheap

| Seam | Build now | Swap later | Why the diff stays small |
|---|---|---|---|
| `SearchCatalogRepository.search()` | Postgres trigram over `works` | Meilisearch/Typesense adapter | controllers and services keep the same call |
| `SourceGateway` (one wrapper around adapters) | direct call + in-process limiter | Redis token bucket shared by workers | one wrapper changes, no call sites |
| Live-fetch execution | inline `await` inside the request | enqueue a job and return `202`/poll | same interface, same response shape |
| Freshness fields | `fetched_at`, `last_seen_at` written from day one | stale-while-revalidate | no migration needed later |
| `SourceReport` + `partial` | already in the contract | circuit breaker fills `status` | response shape unchanged |
| Config | `SEARCH_DB_FIRST`, `AUTO_LIVE_MIN`, per-source TTLs | tune or kill-switch | env only |
| Single-flight | Redis `SET NX` per query key | same | already there |
| Search indexes | trigram now | FTS/partition/index later | additive |

The rule: **every expensive capability sits behind an interface that already exists in the small
version.** That is what "graceful scaling" means in practice — no big-bang migration.

#### Defer until a measurable trigger

| Capability | Add when |
|---|---|
| Queue + worker for hydrations | live-call p95 > 800 ms, or > 500 live fetches/day |
| TMDB daily ID export seed | catalog < ~10k works and users report misses |
| AniList page-sweep mirror | AniList 429s exceed ~1% of live calls |
| Open Library dump import | real book demand (not just "books exist") |
| Meilisearch/Typesense | `works` > ~500k **and** Postgres search p95 > 100 ms |
| Partition `works` | `works` > ~5M |
| Read replica | sustained DB CPU > ~60% |

Until a row in that table is true, adding the machinery costs more (ops, bugs, money) than it
saves.

#### What other teams do

The patterns are consistent across media trackers and catalog apps:

- **Local metadata + provider ID.** Media trackers keep a row per title keyed by the provider's
  ID, show it instantly, and refresh in the background; the UI never waits on TMDB/TVDB/AniList.
  Trakt/Simkl-style apps work this way.
- **Seed from bulk exports, hydrate on demand.** TMDB-based tools pull the daily ID export for the
  full catalogue (ids, titles, popularity) and call `/movie/{id}` only when a title is opened or
  added. Search is local.
- **Rate-limit-aware clients.** AniList clients typically keep a normalized client cache and a
  request queue that respects 90/min (30/min today), coalescing duplicate queries. The API's limit
  forces this even for small apps.
- **Dumps over APIs for books.** Open Library publishes monthly dumps *because* per-request search
  does not scale; book apps key on ISBN/work ID and cache.
- **The universal pattern** is cache-aside with background refresh (read-through +
  stale-while-revalidate), plus request coalescing and a per-provider limiter.
- **What almost nobody does** is call three providers synchronously on every user search at scale.
  The moment traffic is real, that is the first thing to go.

So the recommendation is not "scale now" — it is "persist now, stay DB-first, and keep the
provider calls behind seams that can move to a queue or a bulk loader later".

### 5.7 Postgres-only: is Redis worth it?

Checked in the code, Redis does exactly two jobs:

| Use | Where | If Redis is absent |
|---|---|---|
| Search response cache, 5 min | `CacheService` | Falls back to live calls — already optional |
| Auth rate limits (sliding window) | `RateLimitService` | Auth writes return 503 (fail closed) |

Sessions, email codes, entries and works are already in Postgres.

**Recommendation for this stage: run Postgres-only.** Redis is an extra service, backup and failure
mode for two small jobs, and DB-first search makes the response cache largely redundant.

| Redis job | Postgres replacement |
|---|---|
| Search response cache | Drop it — the catalog *is* the cache |
| Rate-limit counter | `rate_limits(key, window_start, count)` with `INSERT … ON CONFLICT DO UPDATE … RETURNING count` |
| Single-flight lock | In-process `Map<queryKey, Promise>` for one instance; `pg_try_advisory_lock` when you run several |
| Shared token bucket | Per-process limiter now; move to Redis only when several workers share one quota |

Trade-offs:

- **Pro:** one datastore, one backup, transactional consistency, simpler local dev, and no 503 just
  because a cache is down.
- **Con:** rate-limit writes hit the primary (negligible at your volume); a hot counter becomes a
  bottleneck at high QPS; advisory locks hold a pooled connection, so take them only around the
  fan-out, never for a whole request.

Keep the `CacheService` / `RateLimitService` interfaces. When a second instance or real auth traffic
arrives, Redis returns as an implementation swap, not a rewrite. Until then it is infrastructure
you do not need.

---

## 6. API contract

Additive changes; existing clients keep working.

```http
GET /api/search?q=dune&kinds=movie&limit=20
```

- Runs `auto` (§5). Same params as today, plus optional `mode=auto|db` for debugging and tests.
- Response adds:

| Field | Type | Meaning |
|---|---|---|
| `mode` | `"db" \| "live"` | What actually answered |
| `canFetchLive` | boolean | Show the "Fetch live" affordance |
| `stale` | boolean | Catalog answered but the ledger is past TTL |
| `fetchedAt` | string \| null | Last live fetch for this query key |
| `dbCount` | integer | How many catalog rows matched before paging |

```http
POST /api/search/live
{ "q": "dune", "kinds": ["movie"], "page": 1, "limit": 20 }
```

- Same body validation as `GET` (reuse `searchQuerySchema`).
- Always fans out, upserts, and returns the merged page with `newCount`.
- Rate limited per session/IP (§9). Returns `429` when exhausted.
- Chosen as `POST` so the button is the only thing that can trigger upstream cost; browsers and
  crawlers cannot trigger it with a URL.

Both responses keep `query, page, limit, total, partial, tookMs, sources, results`:

- `total` is the catalog match count when `mode=db`; `null` once live results are mixed in
  (source totals are not comparable — current behaviour already sets `null` when sources disagree).
- `results` stays `WorkCandidate[]`. Catalog rows are serialised to the candidate shape and keep
  their `id`; extra stored fields (`backdropUrl`, `updatedAt`) are not added to the search schema.
- All-sources-fail with an empty catalog → `503 source_unavailable` (unchanged). With catalog
  hits → `200`, `partial: true`, `sources` describes the failures.

OpenAPI + `03-api-contract.md` + `pnpm api:postman` are updated in the same change.

---

## 7. UI (Discover)

| State | What the user sees |
|---|---|
| Typing / first search | Existing search bar → results; no new chrome |
| Catalog results, more available | Result count + `· catalog`; a footer button **"Fetch live results"** with the three source badges |
| Auto live fetch | Button absent; the normal result list, source strip shows which sources answered |
| Live in flight | Button → spinner "Searching TMDB, AniList, Open Library…", disabled |
| New results | Appended under a subtle "From live sources" divider; count updates |
| Nothing new | Inline note: "Nothing new — these sources have no titles we don't already have for this search." |
| Everything exhausted | Empty state offers the same button instead of a dead end: "We have everything available right now. More sources are coming." |
| Rate limited | "Live search is cooling down. Try again in a minute." (from the 429 problem detail) |
| Source partially down | Existing per-source status chips stay; catalog results remain visible |

Details:

- The button appears at the end of the catalog results, i.e. when `canFetchLive` is true and the
  current page is the last one. It is never shown while `results.length === 0` and an auto fetch
  is still running.
- Live append is client-side and one-shot in v1: after it runs, later pages come from the catalog
  only. Do not try to splice cursor pages from two sources.
- `aria-live="polite"` on the result count; focus stays on the button (now disabled/done), no focus
  jump.
- Mobile: the button is full-width in the results footer, 44 px min height; the source badges wrap
  underneath.
- Copy is provisional and should be checked against the product voice before merge
  (`Fetch live` vs `Search live sources` vs `Look beyond the catalog`).

---

## 8. Failure modes

| Failure | Behaviour |
|---|---|
| Postgres read fails | Fall back to live fan-out; mark `partial: true`; log/metric. If live also fails → 503 |
| Postgres write fails | Return the live results anyway; log + metric `catalog_write_failed`; ledger not advanced |
| Redis down | Skip the lock and the response cache; still DB-first + live. Duplicate fan-outs are possible but harmless |
| One source times out | Existing partial behaviour; catalog rows already returned stay |
| All sources fail, catalog empty | 503 `source_unavailable` |
| All sources fail, catalog has hits | 200 + `partial: true`; the button stays but is disabled for a minute |
| Empty query | 400 `validation_failed` (unchanged) |
| Rate limit hit | 429 `rate_limited` with `retryAfter` |
| Bad upstream row | Drop the row, keep the rest (adapter contract, unchanged) |

---

## 9. Abuse, cost and privacy

- **Live fetch quota:** signed-in 10/hour, anonymous 3/hour per IP (Redis counter, fail closed like
  auth). The existing search endpoint keeps working without a quota because it is catalog-first.
- **Storage cap:** store at most `limit` results per source per fetch (≤50), and only rows that
  passed the query filters. This bounds a single request to ~150 rows.
- **No query text in analytics.** If search analytics are added later, log `mode`, counts, latency
  and source status — not `q`.
- **Retention:** `search_queries` 180 days; catalog rows pruned only when they have no entries and
  no recent sightings (worker job, later).
- **Attribution:** unchanged — the source badges and the footer attribution already cover
  catalog-served rows, since the row keeps its `source_id`.

---

## 10. Metrics and analytics

| Metric | Why |
|---|---|
| `search_mode_total{mode}` | Is DB-first actually serving traffic? |
| `search_catalog_hits` / `search_live_calls` | The saving this feature exists for |
| `search_live_new_results` histogram | Is the catalog coverage growing? |
| `search_fetch_live_clicks` / `newCount == 0` rate | Is the button useful or noise? |
| `search_latency_ms{mode}` p50/p95 | Catalog must be materially faster |
| `catalog_write_failed_total` | Silent data loss |
| `search_queries` row count + fresh ratio | Coverage health |

Events (if and when analytics land): `search_performed {mode, dbCount, liveNew, partial}`,
`fetch_live_clicked {queryKey}`. No query text, no user id beyond the session.

---

## 11. Tests

**Unit (`search.service.spec.ts`)**

1. DB ≥5 → no adapter called, `mode=db`, `canFetchLive=true`.
2. DB <5 and ledger absent → adapters called once, results persisted.
3. DB <5 and ledger fresh → no adapter call.
4. DB <5 and ledger stale → adapter call.
5. `POST /live` returns only `new` rows and `newCount`.
6. Write failure does not fail the response.
7. Concurrent live calls coalesce (lock).
8. Ranking parity: catalog rows and live rows rank identically for the same set.

**E2E (`apps/api/test/search.e2e-spec.ts`)**

9. First search populates `works`; second identical search makes 0 adapter requests.
10. `kinds=anime` still only calls AniList.
11. Source timeout → 200 partial, catalog rows kept.
12. All sources fail + empty catalog → 503.
13. 429 on the live quota.

**Web**

14. Button renders only when `canFetchLive`; spinner state; append; "nothing new" copy.
15. Keyboard: button reachable, `aria-live` announces the new count.
16. 390 px / 900 px / 1440 px, light + dark, grid + compact: no overflow.

Fixtures stay golden JSON; no network in tests (existing rule).

---

## 12. Delivery phases

| Phase | Change | Ship gate |
|---|---|---|
| 1 | Migration `0002_search_catalog.sql`; `upsertWorks` batch write; call it from the existing live path (no read change) | Catalog fills on real searches; no latency regression |
| 2 | `SearchCatalogRepository` + `auto` mode + ledger + config flag (`SEARCH_DB_FIRST`, default off in prod until measured) | Flag-on staging: repeat search makes 0 upstream calls |
| 3 | `POST /api/search/live` + quota + single-flight | Button works, 429 verified |
| 4 | Discover UI: button, append, empty/rate-limit copy, a11y | Playwright pass at 3 widths |
| 5 | Docs: `05-search-and-sources.md`, `openapi.yaml`, `03-api-contract.md`, codebase map; regenerate Postman | `pnpm api:postman` diff is only the new fields |
| 6 | Ops: prune job, coverage dashboard, tune `AUTO_LIVE_MIN` + TTLs | One week of metrics |

Files expected to change:

```
apps/api/db/migrations/0002_search_catalog.sql      new
docs/product-specs/db/schema.sql                    mirror
apps/api/src/modules/search/search.repository.ts    new (catalog + ledger SQL)
apps/api/src/modules/search/search.service.ts       orchestrator: auto | live
apps/api/src/modules/search/search.controller.ts     POST /search/live
apps/api/src/modules/works/works.repository.ts      upsertWorks (batch)
apps/api/src/shared/search.ts                       mode, canFetchLive, dbCount, newCount
apps/web/src/contract.ts / Search.tsx / styles.css  button + states
apps/api/test/search.e2e-spec.ts                    new cases
docs/product-specs/05-search-and-sources.md         behaviour + acceptance tests
docs/product-specs/openapi.yaml                      two endpoints, new fields
docs/product-architecture/10-codebase-map.md         tables, calls, flow
```

Do not start phase 2 before the decisions in §13 that affect the contract (Q1, Q4, Q5, Q6) are
settled.

---

## 13. Open questions — the discussion list

Recommended answers are marked ★; none are decided yet.

| # | Question | Options | Notes |
|---|---|---|---|
| Q1 | What triggers an automatic live fetch? | (a) fixed 5 ★, (b) page size, (c) 5 **or** no exact/prefix match ★, (d) always | (b) defeats the cache; (c) protects exact-title searches at the cost of one call. Per-kind override? |
| Q2 | Freshness TTL per source | TMDB 24 h, AniList 24 h, Open Library 7 d ★; one global 24 h | TMDB ratings/posters churn; OL metadata is stable |
| Q3 | Do we trust `popularity` across sources in DB ranking? | Keep source priority as tiebreak ★; normalise per source | Existing rule: scores are not comparable |
| Q4 | Pagination when live results exist | One-shot append, catalog-only after ★; or merge cursor pages | Merging two orderings is a rabbit hole |
| Q5 | `total` semantics | Catalog count when `mode=db`, `null` when mixed ★; or an estimate | UI already tolerates `null` |
| Q6 | Button copy | "Fetch live results" / "Search live sources" / "Look beyond the catalog" | Needs a product voice call |
| Q7 | Who can force live | Signed-in only ★ vs anonymous with a tighter quota | Anonymous search is currently public |
| Q8 | Store raw upstream JSON? | Later, when adapters expose it ★; now normalized only | `works.raw` already exists, unused |
| Q9 | Store the query text? | Normalised text for ops, no user id ★; hash only | Privacy + debug trade-off |
| Q10 | Warm the catalog ahead of time? | No in v1; later worker for top titles/queries ★ | Seeding popular titles makes DB-first useful on day one |
| Q11 | Retention | Queries 180 d, unseen works 180 d ★ | Needs the worker that does not exist yet (M6+) |
| Q12 | Cross-source merging | Keep deferred ★ | Revisit with Option C in §3 |
| Q13 | Search engine | `pg_trgm` now ★; Typesense/Meilisearch when DB search p95 > 100 ms | Don't add infrastructure early |
| Q14 | Filters covered by DB search | kinds/year/country/genre ★ | Country is hidden in UI but stays in the API |
| Q15 | Empty-result caching | Keep the 60 s Redis rule ★ | Prevents hammering sources on typo loops |
| Q16 | Does `live` refresh stored metadata? | Yes, upsert updates title/poster/rating ★ | Users see fresher cards; list order is unaffected (`user_entries.updated_at`) |
| Q17 | Metrics exposure | Prometheus counters + a `/api/health`-adjacent admin view? | No admin surface exists yet; log + Grafana is enough |
| Q18 | What if the catalog returns 5 hits but the user wants page 2? | Page 2 reads the catalog; the button appears again at its end | The button is an append, not a page |

Additional pointers worth discussing beyond the user's four steps:

- **"New data only" is a UI concern, not an API one.** The live call must return enough context
  (sources, counts, `newCount`) for the UI to explain *why* a list is short. Otherwise "12 results"
  after a 40-result upstream fetch looks broken.
- **Coverage measurement.** Add a tiny admin-only query (or a script) that reports catalog size,
  per-source counts, and the fraction of searches served from the DB. Without it, tuning Q1/Q2 is
  guesswork.
- **Search-as-you-type.** Once DB-first exists, a 150–250 ms debounced prefix search is cheap and
  feels much better than submit-only. Decide whether that is in scope; it changes the auto-live
  rule (never fan out on keystrokes).
- **Catalog quality gate.** Every live result is stored, including near-matches for a typo query.
  Consider storing only results above a similarity floor, or marking `works` rows with the query
  that introduced them for later pruning.
- **Duplicate title rows from one source.** `(source, externalId)` is unique, but TMDB sometimes
  has regional duplicates. The existing cross-source dedupe decision covers this; just don't
  promise "no duplicates" in the UI copy.
- **Contract growth.** `SearchResponse` is strict and shared with the web app; additive fields must
  land in `shared/search.ts`, OpenAPI, the web `contract.ts`, and the Postman collection together.

---

## 14. Definition of ready

- [ ] Q1, Q2, Q4, Q5, Q6, Q7 answered and recorded in `11-decision-log.md` (ADR for DB-first search)
- [ ] Schema in `docs/product-specs/db/schema.sql` + `02-database-schema.md`
- [ ] Endpoints and fields in `openapi.yaml` + `03-api-contract.md`
- [ ] Behaviour, thresholds and acceptance tests in `05-search-and-sources.md`
- [ ] Failure states and UI copy in `08-ux-flows-and-states.md`
- [ ] `pnpm api:postman` regenerated
- [ ] No open P0 decision

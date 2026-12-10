# Search catalog — persist once, search Postgres first

**Status:** phases 1–2 shipped (ADR-031, ADR-032); parts of 3–5 shipped (ADR-033); 6 draft · **Scope:** search only (M2) · **Updated:** 2026-12-10
**Related:** `05-search-and-sources.md`, `db/schema.sql`, `openapi.yaml`, ADR-005 (ranking), ADR-010 (cache), ADR-031 (write-through), ADR-032 (catalog-first reads), ADR-033 (explicit live mode).

> **In one line:** every title a search returns is saved to Postgres, so the next search answers
> from our own database and only calls TMDB / AniList / Open Library when it has to.

---

## 1. Why

| Benefit | Today | After |
|---|---|---|
| Upstream calls | every search fans out | only new or stale queries |
| Latency | 3 s budget | ~5–20 ms from Postgres |
| Outage | empty page | older results, still usable |
| Foundation | — | filters, Wrapped, recommendations need a local catalog |

**Not in scope:** cross-source merging, crawling whole sources, changing ranking, SQLite mode.

### How a search flows

```mermaid
flowchart TD
  Q["Search: dune"] --> DB["GET /api/search<br/>Postgres catalog"]
  DB --> R1["Catalog page<br/>sources: []"]
  R1 -. "Search providers<br/>GET ?mode=live" .-> LIVE["Call TMDB · AniList · Open Library"]
  LIVE --> SAVE["Upsert into titles<br/>record the query"]
  SAVE --> R2["Live page, appended to the catalog rows"]
```

Two modes, one response shape: **catalog** (the default: DB only) and **live** (`mode=live`:
fan-out, save, return). There is no automatic live fallback; a human asks for it.

---

## 2. Data model

**Keep the single `titles` table** (Option A). One row per `(source, external_id)`, tagged with
`source_id` and `kind`.

| Option | Verdict |
|---|---|
| **A. one `titles` table** | ✅ recommended — existing IDs, index, facets and ranking all work unchanged |
| B. one table per source | ❌ three upsert paths, `UNION` search, polymorphic entries |
| C. `titles` + `title_sources` | ⏸ only when cross-source merging is scheduled; migration is additive |

```mermaid
erDiagram
  titles ||--o{ title_genres : has
  titles ||--o{ title_countries : has
  titles ||--o{ title_platforms : has
  titles ||--o{ user_entries : "listed in"
  titles {
    bigint id PK
    text source_id
    text external_id
    text kind
    text title
    timestamptz fetched_at
    timestamptz last_seen_at
  }
  search_queries {
    text query_key PK
    int result_count
    timestamptz fetched_at
  }
```

Two new columns on `titles`: `fetched_at` (last write from a source) and `last_seen_at` (last time a
search returned it). One new table, `search_queries`, records "did we already ask upstream this?".

```sql
-- 0005_search_catalog.sql
ALTER TABLE titles
  ADD COLUMN fetched_at   timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX titles_last_seen_idx ON titles (last_seen_at DESC);
CREATE INDEX titles_original_title_trgm_idx
  ON titles USING gin (original_title gin_trgm_ops);

CREATE TABLE search_queries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  query_key text NOT NULL UNIQUE,     -- sha256(normalised q + filters)
  q text NOT NULL,                    -- normalised text, ops only
  filters jsonb NOT NULL,
  result_count integer NOT NULL,
  sources jsonb NOT NULL,
  fetched_at timestamptz NOT NULL,
  fetch_count integer NOT NULL DEFAULT 1
);
```

Results are written in one batch (`INSERT … ON CONFLICT DO UPDATE`), facets replaced in bulk, never
one transaction per title. A failed write is logged and never fails the search response.

---

## 3. What we store

Rule: keep a field only if a screen renders it, a filter/sort reads it, or a **scheduled** feature
will read it. Everything else is dropped at the adapter.

| Tier | Fields | Action |
|---|---|---|
| **1 — used now** | source, external id, kind, title, original title, year, poster/backdrop URL, overview, runtime / episodes / pages, rating, popularity, genres, countries, language | already stored |
| **2 — future** | release date, airing status, seasons/volumes, creators, rating count, `is_adult`, external ids | add when the feature is scheduled |
| **3 — drop** | cast/crew, characters, relations, images, videos, budgets, edition lists, full `raw` payload | never store |

Wrapped already has almost everything (`status`, `started_at`, `finished_at`, `rating`, `progress`,
`is_favorite`, genres, runtime). Only **creator** and **release date** are missing — two columns,
not an archive of payloads.

### Storage cost (measured on a 50k-row probe)

| Scenario | Works | Normalised | + raw JSON |
|---|---|---|---|
| Searched-only, 3 years | 0.5 M | ~0.7 GB | ~1.2 GB |
| Warm-up of top titles | 0.3 M | ~0.4 GB | ~0.75 GB |
| Full TMDB + AniList | 1.4 M | ~1.9 GB | ~3.4 GB |
| **All Open Library** | **41 M** | **~56 GB** | **~100 GB** |

- ~1.2 KB per title, ~1.35 KB with the new indexes. About 60% is Postgres structure and indexes,
  not prose.
- Images are **hotlinked** (~60 B URL/title); the browser fetches bytes from the provider CDN.
- **Never mirror all of Open Library.** Store what a search returned, a user added, or a curated
  warm-up pulled.

### Retention: a catalog, not a cache

| Store | Job | Lifetime |
|---|---|---|
| Postgres `titles` | durable metadata for every title seen | **no age-based TTL**, refresh in place |
| Postgres `search_queries` | did we already ask upstream? | 180 days |
| Redis (if kept) | hot responses, locks, limits | minutes |

Delete a title only when upstream says it is gone (keep it while entries reference it), when it was
merged/duplicated, or for moderation. Age is the wrong axis: a 2019 film is still valid in 2027.

---

## 4. Search algorithm

```
catalog:                     # no mode, "" or "none"
  return catalog.search(q, filters, page, limit)

mode=live:
  run adapters (existing timeout / partial logic)
  upsert candidates, refresh ledger
  return the live page
```

| Request | Result |
|---|---|
| no `mode`, `mode=`, or `mode=none` | catalog page; zero upstream calls |
| `mode=live` | live fan-out, persist, ledger write |
| any other `mode` | `400 validation_failed` |

The ledger no longer gates a fetch; it records what was fetched for audit and a future prune.

**Catalog query:** trigram match on `title` / `original_title`, filter by kind/year/country/genre,
order by similarity → popularity → `last_seen_at` → id. Re-run the existing `rankCandidates` on the
rows so ranking stays one implementation. Cursor pagination, no deep `OFFSET`.

**Dedupe:** key is `(source, externalId)` — as today. Cross-source duplicates stay separate
(ADR-005). Live results already stored are refreshed, not returned twice; the response carries
`newCount`.

**Concurrency:** single-flight per query key. One instance → in-process `Map`; several → Postgres
advisory lock (or Redis `SET NX`). A waiting request returns the catalog with `partial: true` after
~1.5 s instead of stacking a second fan-out.

---

## 5. Scaling without a rewrite

**Do not build for scale yet.** Traffic is near zero; one Postgres serves for years. What matters
is that the small version is *shaped* so the big version is a local swap.

```mermaid
flowchart LR
  C["SearchController"] --> S["SearchService"]
  S --> R["Catalog repository"]
  S --> F["Live fetch"]
  R --> PG[("Postgres titles")]
  F --> G["Source gateway"] --> SRC["TMDB · AniList · Open Library"]
  R -. "later, same interface" .-> MS[("Meilisearch")]
  F -. "later, same interface" .-> Q[("Queue + worker")]
```

| Seam | Build now | Swap later |
|---|---|---|
| `CatalogRepository.search()` | Postgres trigram | Meilisearch / Typesense |
| `SourceGateway` | direct call + local limiter | shared Redis token bucket |
| Live fetch | inline `await` | enqueue job, return `202` |
| Freshness | `fetched_at`, `last_seen_at` from day one | stale-while-revalidate, no migration |
| Config | none in this phase | quota and a kill switch via env when live traffic grows |

**Add only when the trigger is real:**

| Capability | Trigger |
|---|---|
| Queue + worker | live p95 > 800 ms, or > 500 fetches/day |
| TMDB ID-export seed | catalog < ~10k and users report misses |
| AniList sweep | 429s > ~1% of live calls |
| Open Library dump | real book demand |
| Search engine | > 500k titles **and** DB p95 > 100 ms |
| Partition `titles` | > 5M titles |
| Read replica | sustained DB CPU > 60% |

### Why per-search fan-out does not scale

AniList allows 30 req/min today → **~43k searches/day**, and only if nothing else calls it. TMDB is
not the constraint; AniList is. The fix is the inversion: **pull once in bulk, serve locally,
hydrate lazily, refresh in the background.** That is what media trackers, TMDB tools and book apps
do — nobody calls three providers synchronously per search at scale.

### Redis

Redis currently does two jobs: a 5-minute search cache and auth rate limits.

| Redis job | Postgres replacement |
|---|---|
| Search response cache | drop it — the catalog *is* the cache |
| Rate-limit counter | `rate_limits(key, window_start, count)` upsert |
| Single-flight | in-process `Map`; advisory lock when multi-instance |

**Run Postgres-only for now.** Keep the service interfaces so Redis can return as a swap when a
second instance or real auth traffic exists.

---

## 6. API and UI

| Change | Detail |
|---|---|
| `GET /api/search` | same params, plus optional `mode=live`; omit/`none` for the catalog |
| `mode=live` | runs a fan-out and upserts; quota + `429` still to come |
| New response fields | none yet; `mode`, `canFetchLive`, `stale`, `dbCount` are later |

**No second endpoint and no `auto`/`db` values.** `mode=live` is the button; the web app calls the
same URL with one extra parameter. Omitting `mode` is the catalog.

Trade-off to accept: this is a `GET` that writes (metadata upsert). That is fine here because the
write is an idempotent refresh, the response is `Cache-Control: no-store`, and the quota (10/hour
signed-in, 3/hour anonymous) stops crawlers or link prefetchers from spending upstream calls. If
abuse ever shows up, the quota is the lever — not a second verb.

| UI state | What the user sees |
|---|---|
| Catalog results | footer button **Fetch live results** |
| Live running | spinner, button disabled |
| New results | appended under "From live sources", count updates |
| Nothing new | "Nothing new — we already have everything for this search." |
| Rate limited | "Live search is cooling down. Try again in a minute." |
| Source down | existing per-source chips; catalog stays visible |

Copy is provisional (`Fetch live` vs `Search live sources`). Mobile: full-width button, 44 px.

---

## 7. Failure modes

| Failure | Behaviour |
|---|---|
| DB read fails (catalog mode) | `503 catalog_unavailable`; `mode=live` still answers |
| DB write fails (live) | return live results; log `catalog_write_failed` |
| Lock unavailable | skip single-flight; duplicate fan-out is harmless |
| One source times out | existing partial behaviour |
| All sources fail | `503 source_unavailable` |
| Live quota hit | `429 rate_limited` + `retryAfter` (not built) |

Abuse plan (not built): live fetch limited to 10/hour signed-in, 3/hour anonymous. Store at most
`limit` rows per source per fetch. No query text in analytics.

---

## 8. Delivery

| Phase | Change | Gate |
|---|---|---|
| 1 ✅ | migration + batch `upsertMany`, called from the live path (ADR-031) | catalog fills, no latency regression |
| 2 ✅ | catalog repository + ledger, originally behind `SEARCH_DB_FIRST` (ADR-032) | repeat search makes 0 upstream calls |
| 3 ◐ | `mode=live` shipped (ADR-033); quota + single-flight pending | button works, 429 verified |
| 4 ◐ | Discover button, append and empty copy shipped; rate-limit copy + a11y review pending | 390 / 900 / 1440 px |
| 5 ◐ | specs, OpenAPI and code map updated; `pnpm api:postman` pending | diff is only the new fields |
| 6 | prune job, coverage dashboard, tune catalog | one week of metrics |

---

## 9. Decisions needed

| # | Question | Recommendation |
|---|---|---|
| Q1 | `total` when live results are mixed | `null` (source totals are not comparable) |
| Q2 | Pagination after live append | one-shot append; catalog-only after |
| Q3 | Who can force live | signed-in only — still open, live is public today |
| Q4 | Rate-limit copy | product-voice call before the quota lands |
| Q5 | Raw upstream JSON | not now; separate table if re-normalisation needs it |
| Q6 | Cross-source merging | stay deferred (Option C later) |

**Decided:** the live fetch is `GET /api/search?mode=live` on the existing endpoint — no
`POST /search/live`. One URL, one contract.

Defaults that need no discussion: queries kept 180 days, `pg_trgm` until DB p95 > 100 ms,
empty-result ledger 60 s, live fetch refreshes stored metadata.

---

## 10. Definition of ready

- [ ] Q1–Q5 answered and recorded in `11-decision-log.md` (ADR for DB-first search)
- [ ] Schema in `schema.sql` + `02-database-schema.md`
- [ ] Endpoints and fields in `openapi.yaml` + `03-api-contract.md`
- [ ] Behaviour and acceptance tests in `05-search-and-sources.md`
- [ ] Failure states and copy in `08-ux-flows-and-states.md`
- [ ] `pnpm api:postman` regenerated
- [ ] No open P0 decision

# 10 — Codebase Map (living architecture reference)

> **This is a living document. It must mirror the code, not the plan.**
> `AGENTS.md` makes this file authoritative for *how the implementation actually works*. When you
> change tables, endpoints, adapters, response processing, or FE↔BE flows, update this file in the
> **same change**. If it disagrees with the code, the **code wins** — fix the map.
> Known spec↔code drift is recorded in [§9 Known gaps](#9-known-gaps--spec-vs-code) so you can tell
> intent from reality. Where a diagram describes intended-but-unimplemented behaviour, it is
> explicitly labelled.

---

## 1. High-level architecture (system context)

```mermaid
flowchart LR
  U[Browser / user] -->|HTTP :5173| FE[Web app<br/>Vite + React + TS<br/>apps/web]
  FE -->|relative /api/*| PX[Vite dev proxy<br/>→ localhost:3001]
  PX --> API[API server<br/>NestJS on Fastify + TS<br/>apps/api<br/>prefix /api]
  API --> PG[(Postgres 15+<br/>catalog · users · entries · imports<br/>sessions · codes · rate limits)]
  API --> ADP[Adapter layer<br/>apps/api/src/adapters]
  ADP --> TMDB[TMDB API]
  ADP --> AL[AniList GraphQL]
  ADP --> OL[Open Library]
  API --> MAIL[Console email transport<br/>6-digit sign-in codes]
  ETL[Operator scripts<br/>apps/api/scripts/migrate.ts · seed.ts · backfill-anilist-titles.ts] --> PG
```

Everything is TypeScript. `apps/api/src/shared` holds the Zod schemas and the types inferred from
them; the API validates with them. The web app keeps a type-only copy of the same shapes in
`apps/web/src/contract.ts`, so it has no runtime dependency on the API package.

---

## 2. Runtime topology (local development)

```mermaid
flowchart TB
  subgraph browser[Browser :5173]
    REACT[React app<br/>main.tsx → AuthProvider → App]
    ROUTER[Hash router<br/>#/ · #/search · #/wrapped]
    REACT --- ROUTER
  end
  subgraph host[Local host]
    VITE[Vite dev server :5173<br/>proxy /api → :3001]
    API[API :3001/api<br/>FastifyAdapter trustProxy]
    PG[(Postgres :5432<br/>omnibus DB)]
  end
  REACT -->|/api/*| VITE --> API
  API --> PG
  API -.->|console| LOG[API stdout<br/>sign-in codes]
```

- `pnpm dev` at the repo root starts **only the API**. Start the web app separately with
  `pnpm --filter web dev` (Vite, port 5173).
- `pnpm db:up` runs `infra/docker-compose.yml` (Postgres only) with credentials from `.env`.
- The Vite proxy keeps browser calls same-origin; the API still applies its own `/api` prefix.
- The browser sends `Origin: http://localhost:5173` on unsafe methods; the global `OriginGuard`
  checks it against `APP_ORIGIN`.

---

## 3. Database

Authoritative DDL: `docs/product-specs/db/schema.sql`, applied as
`apps/api/db/migrations/0001_init.sql`, `0003_rate_limits.sql`, `0004_rename_works_to_titles.sql`,
`0005_search_catalog.sql` and `0006_auth_lockouts.sql` (each in a transaction by
`apps/api/scripts/migrate.ts`).
All
queries are parameterised (`$1, $2, …`) through `DbService`; repositories own SQL, services never
do. `updated_at` is app-managed — no triggers (deliberate, for a future SQLite port).

### 3.1 Entity–relationship diagram (all tables)

```mermaid
erDiagram
  USERS {
    uuid id PK
    text email UK "unique on lower(email)"
    timestamptz email_verified_at
    text display_name
    text avatar_url
    timestamptz created_at
    timestamptz updated_at
  }
  SESSIONS {
    uuid id PK
    uuid user_id FK
    text token_hash UK "HMAC-SHA256 of sid"
    timestamptz expires_at "30d, sliding"
    timestamptz last_used_at
    text user_agent
    text ip
    timestamptz created_at
  }
  EMAIL_CODES {
    uuid id PK
    text email "lowercased · no FK to users"
    text code_hash "HMAC-SHA256 of 6-digit code"
    text purpose "signin"
    smallint attempts "max 5"
    timestamptz expires_at "10 min"
    timestamptz consumed_at "single use"
    timestamptz created_at
  }
  RATE_LIMITS {
    text key PK "auth:req/verify/session:*"
    timestamptz window_start PK "epoch-aligned fixed window"
    integer count "incremented atomically"
  }
  SOURCES {
    text id PK "tmdb/anilist/openlibrary/googlebooks"
    text name
    boolean enabled
    timestamptz created_at
  }
  SOURCE_KINDS {
    text source_id PK "also FK → sources"
    text kind PK "movie/series/anime/book/manga"
  }
  TITLES {
    bigint id PK "identity, string in JSON"
    text source_id FK
    text external_id
    text kind
    text title
    text original_title
    integer year
    text poster_url
    text backdrop_url
    text overview
    text original_language
    integer runtime_min
    integer episodes
    integer total_pages
    numeric rating_external "normalised 0-10"
    numeric popularity
    jsonb raw
    timestamptz fetched_at "last source write"
    timestamptz last_seen_at "last search hit"
    timestamptz created_at
    timestamptz updated_at
  }
  SEARCH_QUERIES {
    bigint id PK
    text query_key UK "sha256(q + filters)"
    text q "normalised, ops only"
    jsonb filters
    integer result_count
    jsonb sources
    timestamptz fetched_at
    integer fetch_count
  }
  TITLE_GENRES {
    bigint title_id PK "also FK → titles"
    text genre PK
  }
  TITLE_COUNTRIES {
    bigint title_id PK "also FK → titles"
    text country PK
  }
  TITLE_PLATFORMS {
    bigint title_id PK "also FK → titles"
    text platform PK
  }
  USER_ENTRIES {
    bigint id PK
    uuid user_id FK
    bigint title_id FK
    text status "planned/watching/reading/completed/on_hold/dropped"
    integer progress
    smallint rating "1-10"
    text notes "<=2000 chars"
    boolean is_favorite
    date started_at
    date finished_at
    timestamptz created_at
    timestamptz updated_at
  }
  IMPORTS {
    uuid id PK
    uuid user_id FK
    text source "mal/goodreads/letterboxd"
    text status "pending/running/completed/failed"
    integer total_rows
    integer matched_rows
    integer unmatched_rows
    text error
    timestamptz created_at
    timestamptz finished_at
  }
  IMPORT_ROWS {
    bigint id PK
    uuid import_id FK
    text external_id
    text title
    integer year
    text status
    integer progress
    smallint rating
    bigint matched_title_id FK
    numeric match_confidence
    text error
  }
  SCHEMA_MIGRATIONS {
    text name PK "migration filename"
    text checksum "SHA-256 · immutable"
    timestamptz applied_at
  }

  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ USER_ENTRIES : has
  USERS ||--o{ IMPORTS : runs
  SOURCES ||--o{ SOURCE_KINDS : serves
  SOURCES ||--o{ TITLES : provides
  TITLES ||--o{ TITLE_GENRES : tagged
  TITLES ||--o{ TITLE_COUNTRIES : originates_in
  TITLES ||--o{ TITLE_PLATFORMS : available_on
  TITLES ||--o{ USER_ENTRIES : referenced_by
  TITLES ||--o{ IMPORT_ROWS : matched_by
  IMPORTS ||--o{ IMPORT_ROWS : contains
```

Notes on the diagram:

- `EMAIL_CODES` is deliberately **not** related to `users` — a code is keyed by email before an
  account exists. `SCHEMA_MIGRATIONS` is standalone (created by the migration runner).
  `SEARCH_QUERIES` is a standalone ledger: it records upstream fetches, not user activity.
- Composite primary keys: `source_kinds(source_id,kind)`, `title_genres(title_id,genre)`,
  `title_countries(title_id,country)`, `title_platforms(title_id,platform)`.
- `UNIQUE` constraints: `lower(email)`, `sessions.token_hash`, `titles(source_id, external_id)`,
  `user_entries(user_id, title_id)`. The last two are what make entry creation and title upserts
  idempotent.
- `titles.source_id` has **no `ON DELETE CASCADE`**; deleting a source row is blocked while titles
  reference it. The three `title_*` facet tables and `user_entries` cascade; `import_rows` uses
  `SET NULL` for a deleted matched title.

### 3.2 Table inventory by purpose

| Group | Tables | Role |
|---|---|---|
| Auth | `users`, `sessions`, `email_codes`, `rate_limits`, `auth_lockouts` | Users, cookie sessions (hashed token), one-time sign-in codes, fixed-window counters, hard lockouts |
| Catalog | `sources`, `source_kinds`, `titles`, `title_genres`, `title_countries`, `title_platforms` | Source registry + normalised titles and facets |
| Search | `search_queries` | Ledger of live fetches (count, sources, timestamp) for audit/future prune; no longer gates a fetch (ADR-033) |
| Personal | `user_entries` | A user's status/progress/rating per title |
| Imports | `imports`, `import_rows` | Import jobs + per-row audit/match confidence |
| Ops | `schema_migrations` | Applied migration names, checksums, timestamps |

Seed (`apps/api/db/seed-sources.sql`, idempotent): `sources` = tmdb, anilist, openlibrary, googlebooks
(disabled); `source_kinds` maps tmdb→movie/series, anilist→anime/manga, openlibrary→book,
googlebooks→book.

### 3.3 Indexes

| Table | Indexes |
|---|---|
| `users` | unique `lower(email)` |
| `sessions` | `user_id`; `expires_at` |
| `email_codes` | `lower(email), created_at DESC`; `expires_at` |
| `rate_limits` | primary key `(key, window_start)`; `window_start` for cleanup |
| `auth_lockouts` | primary key `email`; `locked_until` for cleanup |
| `titles` | `kind, year`; `popularity DESC`; GIN trigram on `title` and `original_title` (`pg_trgm`); `last_seen_at DESC` |
| `search_queries` | unique `query_key`; `fetched_at` for audit/prune |
| `title_genres` / `title_countries` / `title_platforms` | one on the facet column |
| `user_entries` | `user_id, status`; `title_id`; `user_id, updated_at DESC` |
| `imports` | `user_id, created_at DESC` |
| `import_rows` | `import_id`; `matched_title_id` |

### 3.4 Feature → table matrix

| Module | Tables read / written |
|---|---|
| auth | `email_codes` (resend ladder derived from recent rows), `auth_lockouts` (2-hour lock after five wrong codes), `users` (upsert on `lower(email)`), `sessions` (30-day sliding expiry), `rate_limits` (per-IP fixed windows + opportunistic cleanup); sends through `EmailService` (console or Resend, ADR-035/036) |
| titles | `titles` + facet subqueries; `findStoredIds` joins `sources`; `upsertMany` batch-writes titles and facets |
| search | reads `titles` by default; `mode=live` writes `titles` + facets through `titles.upsertMany` (errors logged, never fatal), annotates stored IDs from the write result and records the `search_queries` ledger; also consumes a `search-live:<userId>` fixed window in `rate_limits` through `LiveSearchPolicy` (ADR-034). No response cache (ADR-029) |
| entries | `user_entries`; reads `titles` + facets; writes `titles`/facets in a transaction (`upsertTitle`) |
| imports | `imports` only in code (see gaps — `import_rows` is declared but unused) |
| health | none; `DbService.status()` runs `select 1` |

### 3.5 Data-access path

```mermaid
flowchart LR
  C[Controller] --> S[Service]
  S --> R[Repository]
  R --> D[DbService<br/>global module]
  D --> P[(pg.Pool<br/>max 10, connect 2s)]
  P --> DB[(Postgres)]
  D -. transaction .-> TX["BEGIN → run() → COMMIT<br/>ROLLBACK on error"]
  TX --> DB
```

- `DbService.query<T>(text, params): Promise<T[]>` — parameterised reads/writes; returns rows only.
- `DbService.transaction(run)` — one client, `BEGIN`/`COMMIT`/`ROLLBACK`.
- `status()` → `ok | down | not_configured`; health endpoint maps non-`ok` to `degraded`.
- All JSON is camelCase, all SQL is snake_case; mapping happens in repositories. IDs are strings
  in JSON (titles/user_entries bigint → `String(row.id)`).

---

## 4. Backend ↔ external APIs

Three adapters in `apps/api/src/adapters`, built in
`apps/api/src/modules/search/adapters.provider.ts` from `ENV` (`TMDB_API_KEY`).
`sourcePriority = tmdb → anilist → openlibrary`. No third-party HTTP client: every request uses
native `fetch` through `apps/api/src/adapters/http.ts`.

### 4.1 Source registry (as implemented)

| Source | Base URL | Auth | Endpoints | Kinds | Enabled |
|---|---|---|---|---|---|
| TMDB | `https://api.themoviedb.org/3` | `api_key` query param from `TMDB_API_KEY` | `GET /search/multi`; `GET /movie/{id}`, `/tv/{id}` | movie, series | only if key set (else `status:"disabled"`) |
| AniList | `https://graphql.anilist.co` | none | `POST` GraphQL `Page.media` / `Media(id:)` — one POST per kind | anime, manga | always |
| Open Library | `https://openlibrary.org` | none | `GET /search.json`; `GET /works/{key}.json` | book | always |

Images: TMDB posters at `https://image.tmdb.org/t/p/w500<path>`; Open Library covers at
`https://covers.openlibrary.org/b/id/{cover_i}-L.jpg`.

### 4.2 Shared HTTP layer

```mermaid
flowchart TD
  A[getJson / postJson] --> B[attempt<br/>timeoutMs default 2000]
  B --> C[AbortSignal.any<br/>caller ⊕ timeout]
  C --> D[fetch with<br/>accept + user-agent headers]
  D -->|429| E[UpstreamFailure rate_limited<br/>no Retry-After parsed]
  D -->|!ok| F[UpstreamFailure error<br/>status + statusText]
  D -->|throw/abort| G{aborted?}
  G -->|yes| H[UpstreamFailure timeout]
  G -->|no| I[network error]
  A --> J[request retry loop]
  J -->|GET error, max 1 retry| K[sleep jitter 60-180ms]
  K --> B
  J -->|success| L[response.json]
```

- Global User-Agent: `Omnibus/0.1 (+https://omnibus.app)`.
- GETs get **one retry** (two attempts) on generic `error` failures only; 429 and timeouts are
  **not** retried; POSTs are never retried.
- Per-source timeout is 2 s, nested inside a 3 s global budget (`AbortSignal.any`).

### 4.3 Search fan-out sequence

This runs only when the caller sends `mode=live` (ADR-033). A catalog search never reaches it.

```mermaid
sequenceDiagram
  participant FE as Web app
  participant API as API /api/search
  participant SVC as SearchService
  participant AD as ADAPTERS
  participant TM as TMDB
  participant AL as AniList
  participant OL as Open Library

  FE->>API: GET /api/search?q=...&kinds=...&mode=live
  API->>SVC: SearchQueryDto (Zod)
  SVC->>AD: filter adapters by intersectKinds
  par fan-out (Promise.all, 3s budget)
    AD->>TM: GET /search/multi
    AD->>AL: POST GraphQL (one per kind)
    AD->>OL: GET /search.json
  end
  TM-->>AD: TmdbSearchResponse
  AL-->>AD: AniListPage
  OL-->>AD: OpenLibraryResponse
  AD-->>SVC: AdapterResult[] (candidates/failure/total)
  Note over SVC: SourceReport · dedupe → upsertMany (Postgres) → filters → rank → attach ids<br/>then search_queries ledger write
  SVC-->>API: SearchResponse
  API-->>FE: 200 application/json
```

### 4.4 Normalisation to `TitleCandidate`

All three mappers return the shared strict `TitleCandidate` schema (`apps/api/src/shared/title.ts`).
Shared helpers in `normalise.ts`: `clean` (collapse whitespace), `cleanArray` (dedupe, drop empty),
`cleanCountries` (lower-case), `toYear`/`yearFromDate` (1800–2200), `rating10` (normalise to 0–10,
1 dp), `positiveInt`, `safeUrl` (http/https only), `stripHtml` (strip tags, decode entities).

| TitleCandidate field | TMDB | AniList | Open Library |
|---|---|---|---|
| `source` | `"tmdb"` | `"anilist"` | `"openlibrary"` |
| `externalId` | `id` | `id` | `key` (`/works/OL…W`) |
| `kind` | `media_type` tv/movie | `type` MANGA→manga else anime | `"book"` |
| `title` | `name`/`title` | english→romaji→native | `title` |
| `originalTitle` | `original_*` | `title.native` | — |
| `year` | first 4 of date | `startDate.year` | `first_publish_year` |
| `posterUrl` | `image_base + poster_path` | `coverImage.extraLarge/large` | `covers…/{cover_i}-L.jpg` |
| `overview` | `overview` (strip HTML) | `description` (strip HTML) | `first_sentence` |
| `originalLanguage` | `original_language` | — | `language[0]` |
| `countries` | `origin_country` (lower) | `countryOfOrigin` | — |
| `genres` | `genre_ids` via `GENRES` map, ≤8 | `genres` ≤8 | filtered `subject` ≤8 |
| `platforms` | `[]` (not implemented) | `[]` | `[]` |
| `runtimeMinutes` | `runtime`/`episode_run_time[0]` | `duration` | — |
| `episodes` | `number_of_episodes` | `episodes` | — |
| `totalPages` | — | — | `number_of_pages_median` |
| `externalRating` | `vote_average` (0–10) | `averageScore/10` | — |
| `popularity` | `popularity` | `popularity` | `edition_count` |

Invalid items are dropped by mapper null checks. Source totals are summed only when every adapter
reports a number; otherwise `total` is `null`.

### 4.5 Source failure states

`SourceReport.status` ∈ `ok | timeout | error | rate_limited | disabled`, with `count` and `error`.
`disabled` (TMDB without a key) does **not** count as a failure and does not set `partial`. Upstream
429 becomes `rate_limited` but is not retried and emits no HTTP `Retry-After`.

---

## 5. Response processing (the search pipeline)

`SearchService.search()` — constants: `SOURCE_TIMEOUT_MS=2000`, `REQUEST_BUDGET_MS=3000`. There is
no response cache. The catalog answers by default; `mode=live` fans out and writes through to
`titles` (ADR-033).

```mermaid
flowchart TD
  A[SearchQueryDto<br/>q, mode, kinds, countries, genres, years, page, limit] --> M{mode=live?}
  M -->|no: absent, "" or none| C["catalog.search(): ILIKE trigram + filters<br/>ORDER BY similarity, popularity, last_seen_at"]
  C -->|read failed| E503[503 problem+json<br/>catalog_unavailable]
  C --> CR[catalog response<br/>sources: [], total = catalog count]
  M -->|yes| D[adapters filtered by kinds] -->|none runnable| Z2[empty 200<br/>total null, partial false]
  D --> E[Promise.all fan-out<br/>3s budget / 2s per source]
  E --> REPORT[Build SourceReport + merged candidates<br/>count failures vs successes]
  REPORT --> G{no successes<br/>but failures exist?}
  G -->|yes| Z3[503 problem+json<br/>source_unavailable]
  G -->|no| I[dedupeCandidates<br/>key source:externalId, keep first]
  I --> W["upsertMany<br/>titles + facets, one transaction<br/>fetched_at/last_seen_at = now()"]
  W -->|write failed| X[log catalog_write_failed<br/>fall back to findStoredIds]
  W -->|ok| Y[ids from RETURNING]
  X --> H
  Y --> H[applyFilters<br/>countries · genres · year range]
  H --> J[rankCandidates]
  J --> K[attach stored ids<br/>errors swallowed]
  K --> RESP[Assemble SearchResponse<br/>total, partial, tookMs]
  RESP --> Z4[200 SearchResponse]
```

The write happens **before** filters, so candidates this query filters out still enter the catalog.
Rows are durable: nothing deletes them by age, and images stay hotlinked.

### 5.1 Ranking — deterministic comparator chain

Each step applies only when the previous one ties:

1. `bucket(title, query)` ascending — 0 exact (after NFD + strip accents + lowercase), 1 startsWith,
   2 token contains full query, 3 otherwise.
2. token-overlap similarity descending (Dice-like, epsilon `0.0001`).
3. `popularity` descending (`null` → `-1`).
4. `sourcePriority` ascending (`tmdb`, `anilist`, `openlibrary`, unknown last).
5. `externalId.localeCompare` ascending (fully stable).

### 5.2 Rate-limit counters

| Key pattern | Window | Notes |
|---|---|---|
| `auth:req:cooldown:<email>` | 60 s | 1 hit |
| `auth:req:email:<email>` / `auth:req:ip:<ip>` | 1 h | 5 / 20 hits |
| `auth:verify:email:<email>` / `auth:verify:ip:<ip>` | 10 min | 10 / 30 hits |
| `auth:session:user:<id>` | 1 h | 10 hits |

`RateLimitService.hit()` writes one row per `(key, window_start)` in Postgres with an atomic
`INSERT … ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count`. A count
above the limit denies with `retryAfter` to the end of the epoch-aligned window. Rows older than a
day are deleted opportunistically (roughly 1 in 100 hits). There is **no** response cache (ADR-029),
and a Postgres failure fails closed → `503 dependency_down`.

### 5.3 Error rendering

All exceptions flow through `ProblemDetailsFilter` → RFC 9457 `application/problem+json`:
`{ type: https://omnibus.app/problems/<code>, title, status, detail?, instance, code?, errors? }`.
Defaults: 400→`invalid_request`/`validation_failed`, 401→`unauthorized`, 403→`forbidden`,
404→`not_found`, 429→`rate_limited`, ≥500→`internal_error`. `Retry-After` and `x-request-id`
headers are added when applicable. 5xx details are never leaked to clients.

---

## 6. Frontend ↔ backend interaction

### 6.1 FE request pipeline (server side)

```mermaid
flowchart LR
  REQ[HTTP request] --> PREFIX[global prefix /api]
  PREFIX --> OG[OriginGuard<br/>safe methods bypass ·<br/>unsafe: Origin/Referer must match APP_ORIGIN]
  OG --> PIPE[ZodValidationPipe<br/>nestjs-zod · strict DTOs]
  PIPE --> CTRL[Controller]
  CTRL --> G{SessionGuard?}
  G -->|auth/me, auth/logout, entries, imports| SG[read sid cookie → resolveSession]
  G -->|others| SVC[Service]
  SG --> SVC
  SVC --> REPO[Repository] --> DB[(Postgres)]
  SVC --> AD[Adapters] --> EXT[External APIs]
  SVC --> FILTER[ProblemDetailsFilter on error]
  FILTER --> RES[problem+json]
```

- Cookie: **`sid`**, `HttpOnly`, `SameSite=Lax`, `secure` only in production, `Max-Age=2592000`
  (30 days). Only its HMAC-SHA256 hash is stored. JS cannot read it.
- `OriginGuard` is global; GET/HEAD/OPTIONS always pass; unsafe methods with **no** Origin/Referer
  are allowed (server-to-server/curl); mismatch → `403 forbidden`.
- No CORS plugin is registered — same-origin deployment is assumed.
- `SearchController` calls `LiveSearchPolicy.enforce()` after DTO validation: catalog reads pass,
  `mode=live` resolves the `sid` session and consumes one unit of `search-live:<userId>` (ADR-034).

### 6.2 Endpoints the web app actually calls

Every call uses a relative `/api/...` URL (proxied by Vite in dev) and `credentials: 'include'`;
there is no `Authorization` header or JS token.

| FE call | Method & path | Body / query | Success | Error |
|---|---|---|---|---|
| `AuthProvider.init()` | `GET /api/auth/me` | — | sets `user` from the bare `User` body | sets `user=null` (expected 401 when signed out) |
| `SignIn.sendCode()` | `POST /api/auth/email/request` | `{ email }` | advances to the code step | shows the problem detail |
| `SignIn.submitCode()` | `POST /api/auth/email/verify` | `{ email, code }` | sets `user`; session lives in the `sid` cookie | shows the problem detail |
| `logout()` | `POST /api/auth/logout` | — | clears local user | none |
| `fetchEntries()` | `GET /api/entries` | `status`, `sort`, `limit` (query string; empty filters omitted) | `data.items` → entries | sets error, clears list |
| `handleStatusChange()` | `PATCH /api/entries/{id}` | `{ status }`, plus `finishedAt: "YYYY-MM-DD"` when entering `completed` and `finishedAt: null` when leaving it | replace that row (and its date) in place; no refetch | sets error |
| `handleDelete()` | `DELETE /api/entries/{id}` | — | remove the row locally | sets error |
| `Search.runSearch()` | `GET /api/search` | `q`, `limit=20`; `mode=live` only for the explicit provider fetch | replaces rows (catalog) or appends by `source:externalId` (live); `data` meta | sets error, keeps catalog rows on a live failure |
| `Search.addToList()` | `POST /api/entries` | `{ title, status: "planned" }` | button becomes "Added" | shows the problem detail under the result |

### 6.3 Auth sequence (implemented flow)

```mermaid
sequenceDiagram
  participant B as Browser
  participant FE as AuthProvider
  participant API as API
  participant PG as Postgres
  participant MAIL as Console email

  B->>FE: mount app
  FE->>API: GET /api/auth/me (sid cookie)
  API->>PG: resolveSession(token_hash) → user
  alt valid
    API-->>FE: 200 User
    FE->>FE: setUser(user)
  else missing/expired
    API-->>FE: 401 unauthorized / session_expired
    FE->>FE: setUser(null) → render SignIn
  end

  Note over FE,MAIL: SignIn component — email step → code step
  FE->>API: POST /api/auth/email/request {email}
  API->>PG: read auth_lockouts + codes sent in the last hour/day
  alt locked, or ladder/cap reached
    API-->>FE: 429 rate_limited or sign_in_locked + Retry-After
  else allowed
    API->>MAIL: send 6-digit code (console log, or Resend in production)
    API->>PG: invalidate old codes, insert HMAC(code) 10 min
    API-->>FE: 202 {message, retryAfterSeconds: next ladder step}
  end
  FE->>API: POST /api/auth/email/verify {email, code}
  API->>PG: lockout check, then per-IP verify window
  API->>PG: find active code → check attempts → constant-time hash compare
  API->>PG: fifth wrong code → burn code + 2-hour auth_lockouts row
  API->>PG: findOrCreateUser, session limit 10/h, insert session (30d)
  API-->>FE: 200 {user, isNewUser} + Set-Cookie sid=… (HttpOnly, SameSite=Lax)
  FE->>FE: setUser(user)

  FE->>API: POST /api/auth/logout (sid cookie)
  API->>PG: delete session
  API-->>FE: 204 + clearCookie sid
```

Codes: 6 digits via `crypto.randomInt`, stored as `HMAC-SHA256(code, CODE_SECRET)`, 10-min expiry,
5 attempts, single use. Sessions: `randomBytes(32).toString('base64url')`, stored as
`HMAC-SHA256(token, SESSION_SECRET)`, sliding expiry touched at most hourly. Rate limits fail
**closed** — Postgres down → `503 dependency_down`.

### 6.4 Entries and search from the FE

```mermaid
sequenceDiagram
  participant B as Browser
  participant FE as App / Search
  participant API as API
  participant PG as Postgres

  Note over FE,PG: My list (runs whenever a user is signed in and route is not Discover/Wrapped/Import)
  FE->>API: GET /api/entries?sort=updated_desc&limit=50 (repeats while nextCursor)
  API->>PG: SELECT user_entries JOIN titles (cursor + filters)
  PG-->>API: rows
  API-->>FE: 200 {items, nextCursor}
  FE->>FE: load every page (cap 20), then filter (view/status/kind/query), sort, count views and year stats on the client

  FE->>API: PATCH /api/entries/{id} {status, finishedAt?}
  API->>PG: UPDATE user_entries … RETURNING id
  API-->>FE: 200 Entry
  FE->>FE: replace that row in place (no refetch; list order is preserved)

  FE->>API: DELETE /api/entries/{id}
  API->>PG: DELETE WHERE id AND user_id
  API-->>FE: 204
  FE->>FE: remove the row locally

  Note over FE,PG: Discover (#/search)
  FE->>API: GET /api/search?q=...&limit=20
  API->>PG: catalog trigram query
  API-->>FE: 200 SearchResponse (sources: [])
  FE->>FE: render catalog rows + "Search providers"
  FE->>API: GET /api/search?q=...&mode=live
  API->>PG: upsert candidates + ledger
  API-->>FE: 200 SearchResponse (sources populated)
  FE->>FE: append new rows, keep a per-result source badge (TMDB / AniList / Open Library), total, tookMs, partial, source statuses
  FE->>API: POST /api/entries {title, status:"planned"}
  API->>PG: upsert titles (source, external_id) → upsert user_entries
  API-->>FE: 201 Entry
  FE->>FE: button becomes "Added"
```

For the full server-side search processing path, see [§5](#5-response-processing-the-search-pipeline).

### 6.5 FE routing and proxy

```mermaid
flowchart LR
  HASH[window.location.hash] --> LIST["#/ (and anything else) → ListPage"]
  HASH --> SEARCH["#/search → Search (Discover)"]
  HASH --> WRAP["#/wrapped → Wrapped placeholder<br/>(real wrapped not built)"]
  HASH --> IMPORT["#/import → Import placeholder<br/>(no worker yet)"]
  R["React anchors<br/>href=#/…"] --> HASH
  HASH -. hashchange listener .-> APP[App re-renders]
  subgraph dev[Dev only]
    F[fetch /api/*] --> V[Vite proxy<br/>changeOrigin, prefix kept] --> A[API :3001]
  end
```

The web app is mounted in `main.tsx` as
`<AppearanceProvider><AuthProvider><App /></AuthProvider></AppearanceProvider>`. The proxy forwards
`/api` unchanged to `http://localhost:3001` (the API supplies the `/api` prefix itself).

### 6.5b FE components and local appearance

`apps/web/src` (Shelf interface, ADR-028):

| File | Job |
|---|---|
| `App.tsx` | shell (sidebar + topline + mobile nav), hash routing, entries fetch, status/view/kind/query filters, counts, view counts, year stats, in-place PATCH, delete |
| `AppearanceProvider.tsx` | theme/accent/custom/density context + `AppearanceDialog` |
| `appearance.ts` | accent presets, colour maths, `deriveSurfaces`/`deriveAccent` AA guard, `applyAppearance` |
| `ListPage.tsx`, `EntryCard.tsx`, `Cover.tsx` | My list: continue strip, active-view chip, status pills, grid/compact cards |
| `Search.tsx` | Discover: hero, searchbar, kind chips, source status, catalog → live "Search providers" action, add states |
| `FilterSheet.tsx` | mobile filters bottom sheet: Views then Status, medium, sort |
| `Sidebar.tsx`, `icons.tsx` | navigation, Views (with counts) and the This year card; inline SVG icons |
| `format.ts` | status/kind labels, country names, progress, shelf views + date helpers, `EntrySort` |
| `SignIn.tsx`, `SourceBadge.tsx`, `contract.ts`, `auth.tsx` | auth UI, source badge, type-only contract mirror |
| `styles.css` | the whole design system (tokens, accents, surfaces, cards, dialogs, responsive rules) |

Appearance is per device, not per account. `index.html` carries a no-flash script that applies the
stored theme before first paint; `AppearanceProvider` completes custom accents after mount.
`localStorage` keys: `omnibus-theme`, `omnibus-accent`, `omnibus-accent-custom`, `omnibus-view`.
`document.documentElement` carries `data-theme` and `data-accent`, which `styles.css` keys off. A
System theme follows `prefers-color-scheme` live through a `matchMedia` listener.

### 6.6 Backend endpoint inventory

| Route | Guard | Validation | Status | Notes |
|---|---|---|---|---|
| `GET /api/health` | none | — | 200 / 503 | `{status, version, checks:{database}}`; database down → 503, not configured → degraded |
| `GET /api/search` | none (catalog) / `LiveSearchPolicy` (`mode=live`) | `SearchQueryDto` (Zod), optional `mode=live` | 200 / 400 / 401 / 429 / 503 | public catalog; live needs a session and 10/hour |
| `GET /api/titles/{id}` | none | numeric id check | 200 / 404 | DB-only; no cache/adapter lookup |
| `POST /api/auth/email/request` | OriginGuard | `EmailRequestDto` | 202 / 429 / 503 | console or Resend transport; ladder + 10/day cap |
| `POST /api/auth/email/verify` | OriginGuard | `EmailVerifyDto` | 200 / 401 / 429 / 503 | sets `sid` cookie; 2-hour lock after five wrong codes |
| `GET /api/auth/me` | SessionGuard | — | 200 / 401 | returns bare `User` |
| `POST /api/auth/logout` | SessionGuard | — | 204 | clears cookie + session |
| `GET /api/entries` | SessionGuard | `EntryListQueryDto` (Zod) | 200 / 400 / 401 | query-string filters |
| `POST /api/entries` | SessionGuard | `EntryCreateDto` (Zod) | 201 new / 200 existing / 400 / 401 | accepts `titleId` or `title`; upserts candidate |
| `GET /api/entries/{id}` | SessionGuard | path id | 200 / 401 / 404 | owner-scoped |
| `PATCH /api/entries/{id}` | SessionGuard | `EntryUpdateDto` (Zod) | 200 / 400 / 401 / 404 | returns updated `Entry` |
| `DELETE /api/entries/{id}` | SessionGuard | — | 204 / 401 / 404 | owner-scoped |
| `POST /api/imports` | SessionGuard | `ImportCreateDto` (Zod) | 202 / 400 / 401 | inserts a pending job only |
| `GET /api/imports` | SessionGuard | — | 200 / 401 | camelCase array |
| `GET /api/imports/{id}` | SessionGuard | path uuid | 200 / 401 / 404 | includes `rows` |

---

## 7. Low-level request lifecycle (generic)

```mermaid
sequenceDiagram
  participant C as Client
  participant F as Fastify/Nest + prefix /api
  participant G as Global guard + Zod pipe
  participant CTRL as Controller (thin)
  participant S as Service (behaviour)
  participant R as Repository (SQL)
  participant D as Postgres / adapters

  C->>F: HTTP request
  F->>G: OriginGuard → ZodValidationPipe
  G->>CTRL: typed, authorised input
  CTRL->>S: call service method
  S->>R: repository call
  R->>D: parameterised SQL / upstream fetch
  D-->>R: rows / candidates
  R-->>S: domain objects
  S-->>CTRL: result
  CTRL-->>C: JSON (or problem+json via filter)
```

Layer rule: controllers stay thin; services hold behaviour; repositories own SQL; shared Zod
schemas validate external input; errors are RFC 9457 problem details.

---

## 8. Configuration and dependencies

Injected globally as `ENV` from `apps/api/src/config/env.ts` (Zod-validated at boot):

| Key | Default | Used by |
|---|---|---|
| `NODE_ENV` | `development` | production gates; `secure` cookie flag |
| `PORT` | `3001` | API listen port |
| `APP_ORIGIN` | `http://localhost:5173` | OriginGuard |
| `DATABASE_URL` | — (required in production) | `pg.Pool` (max 10, connect 2 s); all storage, including `rate_limits` |
| `TMDB_API_KEY` | — | TMDB adapter; absence → source `disabled` |
| `EMAIL_PROVIDER` | `console` | auth email transport (`console` logs the code; `resend` posts to the provider, ADR-036) |
| `EMAIL_FROM` | — | auth email sender; required with `resend` |
| `RESEND_API_KEY` | — | Resend API key; required with `resend` |
| `SESSION_SECRET` | — (required in production) | session token HMAC |
| `CODE_SECRET` | — (required in production) | sign-in code HMAC |

AniList and Open Library need no credentials. `.env.example` documents the local defaults.

---

## 9. Known gaps — spec vs code

This section is part of the "mirror the code" promise: it records where the implementation does
**not** match the specs, so you don't mistake intent for reality. Keep it current.

| # | Gap | Reality in code |
|---|---|---|
| 1 | Live search controls | `mode=live` is signed-in, quota'd (10/hour) and single-flight per instance (ADR-034). Still missing: response metadata (`canFetchLive`, `stale`, `dbCount`), `X-RateLimit-*` headers, anonymous live, and the `search_queries` prune job (phases 3–6) |
| 2 | `GET /titles/{id}` | DB-only; no response cache and no adapter `get()` enrichment as the spec describes |
| 3 | Upstream 429 | Surfaced as `source.status="rate_limited"` but not retried; no HTTP `Retry-After` propagated |
| 4 | AniList GraphQL errors | `AniListPage.errors` is declared but ignored → a 200-with-errors looks like `ok` with zero candidates |
| 5 | TMDB platforms / backdrop | `platforms` is always `[]`; `backdrop_url` is never populated from adapters |
| 6 | Rate limits | Auth has the resend ladder (60 s → 1 h), 5/h and 10/day per address, a 2-hour lockout after five wrong codes, and per-IP fixed windows (ADR-035). Missing: search/write/import limits and `X-RateLimit-*` headers |
| 7 | Architecture doc `03` | Shows a Google Books adapter; the code has 3 adapters. Adapter-side/Redis caching is gone (ADR-029) |
| 8 | Import processing | `POST /imports` only inserts a `pending` job. There is no worker to parse an export, write `import_rows`, or advance status; rows are always empty |
| 9 | Multipart imports | OpenAPI documents `multipart/form-data`, but no multipart plugin is registered. Only the JSON body (`{source, username?}`) actually works; `file` uploads are not handled |
| 10 | Wrapped / stats / filters | Specified in OpenAPI, not implemented as routes. `#/wrapped` renders an honest placeholder |
| 11 | Pagination UI | `GET /entries` returns `nextCursor`; the FE loops pages (cap 20) and then filters/counts on the client. Real infinite scroll or server-driven filters are not implemented |
| 12 | Entry editing depth | FE can change status, delete, and add as `planned`; progress/rating/notes editing and dedicated filters (kind/country/genre) are not in the UI |
| 13 | TMDB locally | Without `TMDB_API_KEY`, the TMDB adapter reports `disabled` and video results come only from AniList/Open Library |
| 14 | Sidebar views | Views and the year card are client-side over the loaded pages (cap 20), so a very large shelf shows partial counts until server-side view filters exist. `finishedAt` is written on completion from now on; older completed rows fall back to `updatedAt` |

---

## 10. Change checklist

When you change code, update this map in the same change:

- **Schema / migration** → §3.1 ER diagram, §3.2 inventory, §3.3 indexes, §3.4 matrix.
- **External API / adapter** → §4.1 registry, §4.2 HTTP flow, §4.3 fan-out, §4.4 field mapping.
- **Search processing / ranking / rate limits** → §5 pipeline, ranking order, rate-limit counters.
- **HTTP endpoint / auth / FE flow** → §6.1 pipeline, §6.2 endpoint table, §6.3–6.4 sequences,
  §6.6 inventory. Also update `docs/product-specs/openapi.yaml`,
  `docs/product-specs/03-api-contract.md`, and run `pnpm api:postman` to regenerate the
  Postman collection (the OpenAPI contract is the single source of truth for HTTP).
- **Config** → §8 table.
- **Anything that changes a known gap** (fixes one, or adds one) → update §9.

Related documents: `00-index.md` (overview), `02-data-model.md` (ER intent),
`03-source-adapters.md`, `04-backend-and-auth.md`, `05-frontend.md`, and the specs in
`docs/product-specs/`. This file is the only one that is required to track the **actual code**.

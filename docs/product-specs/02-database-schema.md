# 02 — Database Schema

Authoritative DDL: [`db/schema.sql`](./db/schema.sql). Seed: [`db/seed-sources.sql`](./db/seed-sources.sql).
This document explains the shape, the constraints and the portability rules.

## Entity relationship

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ USER_ENTRIES : has
  USERS ||--o{ IMPORTS : runs
  SOURCES ||--o{ SOURCE_KINDS : serves
  SOURCES ||--o{ TITLES : provides
  TITLES ||--o{ USER_ENTRIES : "referenced by"
  TITLES ||--o{ TITLE_GENRES : tagged
  TITLES ||--o{ TITLE_COUNTRIES : "originates in"
  TITLES ||--o{ TITLE_PLATFORMS : "available on"
  IMPORTS ||--o{ IMPORT_ROWS : contains
  TITLES ||--o{ IMPORT_ROWS : "matched by"

  USERS {
    uuid id PK
    text email
    timestamptz email_verified_at
    text display_name
    text avatar_url
    timestamptz created_at
  }

  SESSIONS {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz last_used_at
    text user_agent
    text ip
  }

  EMAIL_CODES {
    uuid id PK
    text email
    text code_hash
    text purpose
    smallint attempts
    timestamptz expires_at
    timestamptz consumed_at
  }

  RATE_LIMITS {
    text key PK
    timestamptz window_start PK
    int count
  }

  SOURCES {
    text id PK
    text name
    bool enabled
  }

  TITLES {
    bigint id PK
    text source_id FK
    text external_id
    text kind
    text title
    text original_title
    int year
    text original_language
    int runtime_min
    int episodes
    int total_pages
    numeric rating_external
    jsonb raw
    timestamptz fetched_at
    timestamptz last_seen_at
  }

  SEARCH_QUERIES {
    bigint id PK
    text query_key UK
    text q
    jsonb filters
    int result_count
    jsonb sources
    timestamptz fetched_at
    int fetch_count
  }

  USER_ENTRIES {
    bigint id PK
    uuid user_id FK
    bigint title_id FK
    text status
    int progress
    smallint rating
    text notes
    bool is_favorite
    date started_at
    date finished_at
  }
```

`email_codes` is intentionally not related to `users`: the account may not exist until the code is
verified, so the table is keyed by email.

## Enums (stored as text + CHECK, not Postgres ENUM)

| Field | Values |
|---|---|
| `titles.kind` | `movie`, `series`, `anime`, `book`, `manga` |
| `user_entries.status` | `planned`, `watching`, `reading`, `completed`, `on_hold`, `dropped` |
| `imports.source` | `mal`, `goodreads`, `letterboxd` |
| `imports.status` | `pending`, `running`, `completed`, `failed` |
| `email_codes.purpose` | `signin` |

Text + CHECK is deliberate: adding a value is a normal migration, and SQLite supports the same
constraint.

## Table reference

### `users`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK, app or DB generated |
| `email` | text | Required; unique on `lower(email)` |
| `email_verified_at` | timestamptz | Set on first successful code verification |
| `display_name` | text | Optional, editable later |
| `avatar_url` | text | Optional |
| `created_at`, `updated_at` | timestamptz | App-managed |

Normalise email to lowercase before insert. The unique index is on `lower(email)` so mixed-case
duplicates are impossible.

### `sessions`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → users, cascade delete |
| `token_hash` | text | Unique; HMAC-SHA256 of the raw cookie token |
| `expires_at` | timestamptz | 30 days from creation, sliding on use |
| `last_used_at` | timestamptz | Updated on authenticated requests (throttled) |
| `user_agent`, `ip` | text | For the device/session list |
| `created_at` | timestamptz | |

The raw token exists only in the cookie. A database leak does not expose live sessions.

### `email_codes`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `email` | text | Lowercased |
| `code_hash` | text | HMAC-SHA256(code, `CODE_SECRET`) |
| `purpose` | text | `signin` for v1 |
| `attempts` | smallint | Incremented on failed verify; max 5 |
| `expires_at` | timestamptz | 10 minutes after creation |
| `consumed_at` | timestamptz | Set on success; single use |
| `created_at` | timestamptz | |

Requesting a new code invalidates any active code for that email. Expired or consumed rows are
deleted by a cleanup job after 24 hours.

### `rate_limits`

| Column | Type | Rules |
|---|---|---|
| `key` | text | Limit key, e.g. `auth:req:email:<email>` |
| `window_start` | timestamptz | Epoch-aligned start of the fixed window |
| `count` | integer | Incremented atomically per hit; default 0 |

Primary key `(key, window_start)`. `RateLimitService` floors `now` to the window length and runs one
`INSERT … ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count`. A count
above the limit denies with `retryAfter` to the end of the window. Rows older than a day are deleted
opportunistically by the service. Postgres is the only store (ADR-029).

### `auth_lockouts`

| Column | Type | Rules |
|---|---|---|
| `email` | text | PK, lowercased |
| `reason` | text | `too_many_attempts` for v1 |
| `locked_until` | timestamptz | Now + 2 hours on the fifth wrong code |
| `created_at` | timestamptz | |

A hard sign-in lockout (ADR-035). Fixed windows cannot express "two hours from the last failure",
so this is an absolute timestamp rather than a counter. `AuthService` reads it before both
`request` and `verify`; expired rows are deleted on read, and any row older than a day is cleared
on the next lockout write.

### `sources` and `source_kinds`

`sources` is the registry (`tmdb`, `anilist`, `openlibrary`, `googlebooks`). `source_kinds` records
which kinds each source serves, so the search service can fan out only to relevant adapters.

### `titles`

| Column | Type | Rules |
|---|---|---|
| `id` | bigint identity | PK |
| `source_id` | text | FK → sources |
| `external_id` | text | Source's id |
| `kind` | text | CHECK enum |
| `title` | text | Required |
| `original_title` | text | Optional |
| `year` | integer | Release/first-publish year |
| `poster_url`, `backdrop_url` | text | Optional |
| `overview` | text | Optional |
| `original_language` | text | ISO 639-1 where possible |
| `runtime_min` | integer | Movies |
| `episodes` | integer | Series/anime |
| `total_pages` | integer | Books/manga |
| `rating_external` | numeric(3,1) | Normalised to 0–10 |
| `popularity` | numeric | Source-specific; used for ranking only |
| `raw` | jsonb | Original payload for debugging |
| `fetched_at` | timestamptz | Last write from a source |
| `last_seen_at` | timestamptz | Last time a search returned it |
| `created_at`, `updated_at` | timestamptz | App-managed |

`UNIQUE (source_id, external_id)` is the dedupe rule within a source. Cross-source merging is
explicitly out of scope for v1.

### `title_genres`, `title_countries`, `title_platforms`

Join tables instead of arrays. This is portable to SQLite, indexable, and makes filters
(`genre = drama`, `country = KR`) straightforward.

| Table | Columns | Index |
|---|---|---|
| `title_genres` | `title_id`, `genre` (PK both) | `genre` |
| `title_countries` | `title_id`, `country` (PK both) | `country` |
| `title_platforms` | `title_id`, `platform` (PK both) | `platform` |

### `search_queries`

A ledger of what has been asked upstream, separate from the catalog. It answers "did we already
search this?" and is pruned after 180 days; it is not user-facing and never stores analytics
identity.

| Column | Type | Rules |
|---|---|---|
| `id` | bigint identity | PK |
| `query_key` | text | Unique; `sha256(normalised q + filters)` |
| `q` | text | Normalised query text (ops only) |
| `filters` | jsonb | Normalised kinds/countries/genres/years |
| `result_count` | integer | Results returned by the last fetch |
| `sources` | jsonb | Per-source status and counts |
| `fetched_at` | timestamptz | Last upstream fetch |
| `fetch_count` | integer | Number of fetches |

### `user_entries`

| Column | Type | Rules |
|---|---|---|
| `id` | bigint identity | PK |
| `user_id` | uuid | FK → users, cascade |
| `title_id` | bigint | FK → titles, cascade |
| `status` | text | CHECK enum |
| `progress` | integer | `>= 0`; episodes, chapters or pages by kind |
| `rating` | smallint | 1–10 or null |
| `notes` | text | Max 2,000 chars enforced by API |
| `is_favorite` | boolean | Default false |
| `started_at`, `finished_at` | date | Optional |
| `created_at`, `updated_at` | timestamptz | App-managed |

`UNIQUE (user_id, title_id)` means one entry per person per title, which makes add/import idempotent.

### `imports` and `import_rows`

Reserved for the import feature. `imports` is the job; `import_rows` is the audit and review queue.
Unmatched rows stay here so the UI can offer manual matching. Keeping the summary after deleting
rows is acceptable after 90 days.

## Index rationale

| Index | Serves |
|---|---|
| `users_email_lower_uk` | Login lookup, duplicate prevention |
| `sessions_token_hash` (unique) | Session resolution on every request |
| `sessions_expires_idx` | Cleanup job |
| `email_codes_email_idx` | Active code lookup and request throttling |
| `rate_limits(key, window_start)` (PK) | Atomic fixed-window counter upsert |
| `rate_limits_window_start_idx` | Opportunistic cleanup of old windows |
| `titles(source_id, external_id)` (unique) | Upsert and import matching |
| `titles_kind_year_idx` | Browse and filters |
| `titles_title_trgm_idx` | Fuzzy title search |
| `titles_last_seen_idx` | Catalog freshness and ordering |
| `titles_original_title_trgm_idx` | Fuzzy original-title search |
| `search_queries_fetched_at_idx` | Ledger prune and freshness checks |
| `title_*_idx` | Genre/country/platform filters |
| `user_entries(user_id, status)` | My List tabs |
| `user_entries(user_id, updated_at)` | Recent activity |
| `user_entries(title_id)` | "Who else has this" later |

## Portability to SQLite (future local-first)

| Postgres | SQLite | Note |
|---|---|---|
| `uuid` | `TEXT` | App-generated UUID v4/v7 |
| `bigint identity` | `INTEGER PRIMARY KEY` | Same monotonic behaviour |
| `timestamptz` | `TEXT` ISO-8601 | Store UTC, parse in the repository |
| `jsonb` | `TEXT` | JSON string |
| `boolean` | `INTEGER` 0/1 | Repository maps |
| `numeric` | `REAL` or `TEXT` | Ratings are small; REAL is fine |
| `inet` | `TEXT` | We already store `ip` as text |
| `pg_trgm` / GIN | FTS5 | Search strategy lives behind the repository |
| `gen_random_uuid()` | app-generated | Do not depend on the DB function |

Rules that keep the port realistic:

- No arrays, no `jsonb` operators in queries, no Postgres-only types in core tables.
- All engine-specific search is behind `SearchRepository`.
- No database triggers; timestamps are set by the service layer.
- No `ON CONFLICT` semantics that SQLite cannot express in the same form; use explicit upsert in
  the repository.

## Search strategy

- **Postgres:** `pg_trgm` on `titles.title`, plus join filters on the attribute tables.
- **SQLite (later):** FTS5 virtual table over title, plus `LIKE` fallback.
- The API never exposes SQL; `SearchRepository` returns ranked `Title` rows.

## Retention and cleanup jobs

| Data | Retention | Job |
|---|---|---|
| Consumed/expired `email_codes` | 24 hours | Every 10 minutes |
| `rate_limits` windows | 24 hours | Opportunistic, ~1 in 100 hits |
| Expired `sessions` | Delete after expiry | Daily |
| `import_rows` | 90 days | Daily |
| Share images | 30 days | Daily lifecycle rule |
| Deleted accounts | Hard delete within 30 days | On request + scheduled |

## Migration rules

1. Forward-only; every migration has a rollback note.
2. Expand/contract for destructive changes: add column → backfill → switch reads → drop old.
3. No migration runs automatically on API boot in production.
4. Seeds are idempotent and separate from migrations.
5. A migration is tested against a production-like dump before release.

## Acceptance checks

These queries must pass after a fresh migrate + seed:

```sql
-- 1. Sources seeded
SELECT count(*) FROM sources;              -- 4

-- 2. One entry per user/title
INSERT INTO user_entries (user_id, title_id, status)
VALUES ('00000000-0000-0000-0000-000000000000', 1, 'planned');
-- second insert must fail with unique violation

-- 3. Kind and status are constrained
INSERT INTO titles (source_id, external_id, kind, title)
VALUES ('tmdb', 'x', 'podcast', 'Nope');   -- must fail

-- 4. Attribute filters
SELECT w.title
FROM titles w
JOIN title_countries c ON c.title_id = w.id
JOIN title_genres g ON g.title_id = w.id
WHERE c.country = 'KR' AND g.genre = 'Drama';
```

## Open questions

- `titles.id` as bigint (current) or uuid (nicer for public URLs)? Bigint is kept for SQLite
  simplicity; the API serialises it as a string.
- Do we need `title_platforms` in v1, or is a single `platform` column enough?
- Should `imports` ship in v1 or v1.1? The schema is reserved either way.

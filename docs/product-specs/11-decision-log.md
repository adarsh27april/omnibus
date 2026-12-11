# 11 — Decision Log (ADRs)

Every non-obvious choice, why it was made, and what would reverse it. Status: `accepted`,
`proposed`, `superseded`, `rejected`. A P0 decision must be `accepted` before the related code
starts.

Format: **ID · title · status · context · decision · consequences**.

---

## ADR-001 · Media model: coarse kind plus attributes

**Status:** accepted · table renamed to `titles` by ADR-030

**Context:** The product covers movies, series, anime, books, manga, dramas and cartoons. Modelling
each as its own type explodes the schema and the UI.

**Decision:** One `titles` table with `kind ∈ {movie, series, anime, book, manga}` and attributes
(`origin_country`, `original_language`, `genres`, `platform`). "Turkish drama" is
`kind=series, country=TR, genre=Drama`; "K-drama" is `country=KR`.

**Consequences:** Filters are uniform; adding a medium is a new `kind` value. Loses some
medium-specific depth (e.g. seasons/episodes hierarchy), which is deferred.

---

## ADR-002 · Three-table catalog: sources, titles, user_entries

**Status:** accepted · table renamed to `titles` by ADR-030

**Context:** Titles come from external APIs; users attach personal state.

**Decision:** `sources` (registry), `titles` (catalog, unique by `(source_id, external_id)`),
`user_entries` (personal state, unique by `(user_id, work_id)`). Attribute joins in
`work_genres`, `work_countries`, `work_platforms`.

**Consequences:** Clean separation of catalog and personal data; idempotent imports and adds.
Cross-source dedupe is deferred.

---

## ADR-003 · Stack: Vite + React + TS, Node + NestJS + TS, Postgres, Redis, Zod

**Status:** accepted · Redis part amended by ADR-029 (deferred; Postgres-only in v1)

**Context:** Needed one language across web and API, strong typing, fast iteration, a small
operational surface.

**Decision:** Vite + React + TypeScript on the web; Node + NestJS (on the Fastify adapter) +
TypeScript on the API; Postgres for storage; Redis for cache and rate limits; Zod for validation
shared across the stack. See ADR-025 for the framework choice.

**Consequences:** One toolchain, shared types. No Python services. The existing Python ETL is
ported to TypeScript scripts.

---

## ADR-004 · Passwordless email with a six-digit code

**Status:** accepted

**Context:** Passwords add reset flows, hashing, breach risk. Social login adds provider setup and
privacy surface. The user explicitly excluded Google and phone.

**Decision:** Email + six-digit code. Code hashed at rest (HMAC), 10-minute lifetime, single use,
5 attempts, per-email and per-IP rate limits. Session cookie on success.

**Consequences:** Depends entirely on transactional email deliverability. Lost email access means
lost account in v1. Magic links and backup email are post-v1.

**Reversal trigger:** If deliverability proves unreliable, add magic link or a second factor.

---

## ADR-005 · Server-side sessions in an HttpOnly cookie

**Status:** accepted

**Context:** Tokens in `localStorage` are exposed to XSS.

**Decision:** 32-byte random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie; only its
HMAC is stored in `sessions`. 30-day sliding expiry, throttled `last_used_at` updates.

**Consequences:** Requires same-origin deployment (or careful CORS + `SameSite=None`). No token
access from JavaScript.

---

## ADR-006 · No guest draft; sign in at add time

**Status:** accepted

**Context:** An earlier idea stored a guest's pending add in `localStorage` and imported it after
sign-in.

**Decision:** Remove the draft entirely. Search and detail are public; `POST /entries` requires a
session. The pending work lives in memory for the sign-in round trip only.

**Consequences:** Simpler, fewer privacy questions, no draft merge bugs. A reload mid-sign-in loses
the pending add; the UI says so.

---

## ADR-007 · Status vocabulary

**Status:** accepted

**Decision:** `planned`, `watching`, `reading`, `completed`, `on_hold`, `dropped`. `watching` and
`reading` are both kept so the UI can label by kind without inference.

**Consequences:** UI maps kind → default in-progress label. Importers map their vocabularies onto
these six.

---

## ADR-008 · Text + CHECK instead of Postgres ENUM

**Status:** accepted

**Context:** Enums must also work in SQLite later.

**Decision:** Store enum-like fields as `text` with `CHECK` constraints.

**Consequences:** Adding a value is a normal migration; SQLite parity is easy. Slightly weaker
typing at the DB level; Zod enforces it at the edge.

---

## ADR-009 · Join tables for genres, countries, platforms

**Status:** accepted

**Context:** Arrays (`text[]`) are convenient in Postgres but not portable and awkward to index.

**Decision:** One join table per attribute, composite primary key, index on the value column.

**Consequences:** Portable, filterable, indexable. Slightly more write code; queries need joins.

---

## ADR-010 · Plain portable SQL, no triggers

**Status:** accepted

**Context:** A future local-first mode runs the same schema on SQLite.

**Decision:** Portable SQL only; app-managed `updated_at`; no DB triggers; no Postgres-only types in
core tables; engine-specific search behind a repository.

**Consequences:** Same schema runs in both engines. The app owns timestamps; bugs there are
app bugs, not silent DB behaviour.

---

## ADR-011 · v1 sources: TMDB, AniList, Open Library

**Status:** accepted

**Context:** Need broad coverage with free or cheap APIs and stable ids.

**Decision:** TMDB for non-anime video, AniList for anime and manga, Open Library for books.
Google Books and OMDb are later.

**Consequences:** Requires attribution. Cross-source duplicates exist and are shown separately.
Adapter interface keeps sources swappable.

---

## ADR-012 · Adapter interface with normalised candidates

**Status:** accepted

**Decision:** Every source implements `search` and `get`, returning `TitleCandidate`. Adapters never
write to the DB and never throw for expected upstream failures.

**Consequences:** The app never learns source-specific shapes. New sources are additive. Each
adapter needs golden fixtures and its own rate-limit etiquette.

---

## ADR-013 · Fork the friend's repo with written permission

**Status:** accepted

**Context:** The original repo is not owned by the user and has no inherited license.

**Decision:** Fork with written permission, tag the original state `v1-original`, credit the
original author, and choose a license for the new code explicitly.

**Consequences:** Legal clarity. The credit and permission must be kept with the project. No
license is assumed from the parent.

---

## ADR-014 · Monorepo layout

**Status:** accepted

**Decision:** `apps/web`, `apps/api`, `apps/worker`, `packages/shared`, `packages/adapters`,
`packages/import`, `db/`, `scripts/`, `docs/`, `infra/`.

**Superseded in part by ADR-027:** the `packages/*`, `db/` and `scripts/` entries no longer exist as
separate top-level folders; their code now lives under `apps/api`.

**Consequences:** Shared types and validation in one place. Requires workspace tooling and a
consistent build pipeline.

---

## ADR-015 · pnpm workspaces (proposed)

**Status:** proposed

**Context:** Need fast, strict workspace installs.

**Decision:** pnpm workspaces, single lockfile.

**Consequences:** Strict node_modules; some tooling needs configuration. Reversible.

---

## ADR-016 · Drizzle ORM with generated SQL migrations (proposed)

**Status:** proposed

**Context:** Need typed queries and plain SQL migrations that stay portable.

**Decision:** Drizzle for the schema and queries; migrations generated as plain SQL and committed.

**Consequences:** Typed queries, readable SQL. Must not lean on Postgres-only features in core
tables.

---

## ADR-017 · Share images via Satori + resvg (proposed)

**Status:** proposed

**Context:** Wrapped needs a downloadable image.

**Decision:** Render React-like markup to SVG with Satori, rasterise with resvg, cache in object
storage.

**Consequences:** No headless browser in production. Limited CSS subset; design within it.

---

## ADR-018 · Forward-only migrations, expand/contract

**Status:** accepted

**Decision:** Migrations are ordered, immutable once applied to staging, forward-only, with a
rollback note. Destructive changes use expand/contract.

**Consequences:** No down-migrations to maintain. Requires discipline for destructive changes.

---

## ADR-019 · Rate limits in Redis, fail closed for auth

**Status:** superseded by ADR-029

**Decision:** Sliding-window limits in Redis. If Redis is unavailable, auth writes return 503
rather than allowing unlimited attempts.

**Consequences:** Redis is on the auth critical path. Search and reads may degrade instead.

**Superseded:** rate limits are now Postgres fixed-window counters (ADR-029). The fail-closed
behaviour and numeric limits are retained; only the store and window shape change.

---

## ADR-020 · RFC 9457 problem details for errors

**Status:** accepted

**Decision:** All errors are `application/problem+json` with `type`, `title`, `status`, `code`, and
optional `errors[]`.

**Consequences:** Consistent client handling. Needs a shared error mapper.

---

## ADR-021 · Two pagination modes

**Status:** accepted

**Decision:** Page-based for `/search` (external sources), cursor-based for `/entries` (stable under
writes).

**Consequences:** Two client helpers. Cursors are opaque and must not be constructed by clients.

---

## ADR-022 · Wrapped computed from the database, not a third party

**Status:** accepted

**Decision:** Wrapped aggregates the user's own entries for a year: counts, minutes, pages, top
genres/countries, favourites.

**Consequences:** Privacy-friendly and cheap. Requires correct duration/page metadata; missing
metadata means approximate totals.

---

## ADR-023 · First-party analytics only

**Status:** accepted

**Decision:** Server-authoritative events, no ad trackers, no cross-site identifiers, no PII in
events.

**Consequences:** Limited attribution. Consent requirements depend on the final vendor.

---

## ADR-024 · Local-first is deferred, not abandoned

**Status:** accepted

**Context:** A SQLite/OPFS mode is a differentiator but not v1 scope.

**Decision:** Keep the schema portable and put engine-specific behaviour behind repositories now;
build nothing local-first in v1.

**Consequences:** Small ongoing discipline cost; keeps the future option open.

---

## ADR-025 · Backend framework: NestJS on the Fastify adapter

**Status:** accepted (refines ADR-003; reversible)

**Context:** The API has clear bounded contexts: auth, users, titles, search, entries, imports,
wrapped. ADR-003 named Fastify but not how to structure the code. Even as a solo build, the project
benefits from enforced structure, dependency injection and one place for cross-cutting concerns
(session guard, validation, error mapping, logging). NestJS provides these and runs on the Fastify
adapter, so the runtime properties chosen in ADR-003 are preserved.

**Decision:** Build `apps/api` with NestJS using `@nestjs/platform-fastify`. Use `nestjs-zod` so the
Zod schemas in `apps/api/src/shared` are the DTOs and the OpenAPI metadata source. Organise by feature
module; keep behaviour in services and SQL in repositories.

**Consequences:**

- More files and boilerplate than plain Fastify. Decorators require `experimentalDecorators`,
  `emitDecoratorMetadata` and `reflect-metadata`.
- Guards, pipes, filters and interceptors give single homes for rate limiting, session auth, Zod
  validation, problem-details errors and request logging.
- Unit tests use `@nestjs/testing`; e2e tests boot the app and call `app.getHttpServer()`.
- The contract stays contract-first: `openapi.yaml` remains authoritative, and the generated spec is
  diffed against it in CI rather than replacing it.
- The worker stays a plain Node process; it reuses services/repositories without NestJS overhead.
- Replacing NestJS later means rewriting the HTTP layer, not the services or schema, because the
  layering keeps framework code at the edges.

**Reversal trigger:** If decorator/DI overhead costs more delivery time than it saves, the modules
map back to Fastify plugins with the services and repositories unchanged.

---

## ADR-026 · Product name: Omnibus

**Status:** accepted (settles the name half of OD-3)

**Context:** `watchread` was a placeholder so the docs could be written without blocking on branding.
It had to be settled before any UI work, because the name reaches into package scopes, the database
name, container names, problem-detail type URIs and the email sender. The name also had to fit the
newsprint/magazine identity, cover all six kinds rather than one medium, and not already be a product
in this category.

A survey of about 65 candidates found that the obvious vocabulary is occupied. Every warm,
shelf-and-binding noun is already a book or film tracker (Shelfmark, Dogear, Flyleaf, Shelf Life,
Nightstand, Bookplate, Casebound, Deckle, Ephemera, Boxset, Dust Jacket, Matinee, Rerun, Deep Cut),
and every single-word `.com` checked was registered.

**Decision:** The product is **Omnibus**. Code identifiers use the lowercase form `omnibus`:
package scope `@omnibus/*`, database and role `omnibus`, containers `omnibus-postgres` and
`omnibus-redis`. The wordmark is lowercase `omnibus` beside the `WEEKLY` badge. Problem-detail type
URIs and the email sender use `omnibus.app` as a placeholder until the domain half of OD-3 is settled.

**Consequences:**

- An **omnibus** is the trade term for a collected edition, which is what this product is, and it is a
  real format on an anime/manga shelf. The word also means a bus, so search is noisy.
- The trademark position is unresolved. Neither the name nor `omnibus.app` is confirmed clear.
- No data migration was needed when the name changed: nothing was pushed, and the local database held
  only seeded reference rows.
- `@omnibus` must be checked for npm scope availability before anything is published.
- The candidate survey should be repeated closer to launch; app stores change.

**Reversal trigger:** A trademark conflict, or failing to secure a domain at launch. Renaming stays
mechanical while nothing is published.

---

## ADR-027 · Two apps, no shared workspace packages

**Status:** accepted (supersedes the `packages/*`, `db/` and `scripts/` parts of ADR-014;
reversible)

**Context:** The rewrite started with `packages/shared` (Zod schemas) and `packages/adapters`
(TMDB / AniList / Open Library) so that both apps could import them. In practice only the API uses
the adapters and the schemas; the web app needs nothing but the JSON shapes. The extra packages
bought no runtime benefit and cost pre-build steps (`predev`, `prebuild`, `pretest`), workspace
links and two more tsconfigs.

**Decision:** Keep exactly two applications — `apps/api` (backend) and `apps/web` (frontend) — and
put everything the backend needs inside `apps/api`:

- `apps/api/src/shared` — Zod schemas and the types inferred from them;
- `apps/api/src/adapters` — source adapters;
- `apps/api/db` — migrations and seed;
- `apps/api/scripts` — operator CLIs.

The web app keeps a type-only mirror of the HTTP shapes in `apps/web/src/contract.ts` and never
imports API code. `openapi.yaml` stays the authoritative contract; the API's Zod schemas are its
runtime implementation.

**Consequences:**

- No pre-build steps: `nest build` and `vite build` are independent.
- The contract shapes exist twice (Zod in the API, plain types in the web app). They must change
  together; the web copy is small and type-only.
- No new `packages/*` unless a real second consumer appears. The planned worker is `apps/worker`
  and reuses the API's schemas rather than a shared package.

---

## ADR-028 · Shelf interface, accent-tinted surfaces and local appearance

**Status:** accepted (UI direction; implemented in `apps/web`)

**Context:** The rewrite inherited the original project's newsprint/brutalist static UI. Four
directions were explored under `design/explorations/` — Reading Room, Index, Backlot and Shelf —
with Shelf chosen as the direction to build. The web app needed a real design system rather than
inline styles: a layout, a token set, theming, and a density choice, without pulling in a UI library
or adding a second app (ADR-027).

**Decision:**

- **Shelf** is the interface: a persistent sidebar (collapsing to a bottom nav on mobile), grouped
  browsing, a "pick up where you left off" strip, and rounded mixed-media cards.
- The sidebar's second group is **Views** (Continue, Finished this year, Favourites, Recently
  added) with a **This year** card underneath (finished ring, in progress, rated, pages read).
  **Status filtering lives in the page pills only**, so the sidebar never repeats it.
- Views also appear at the top of the **mobile filter sheet**, since the sidebar collapses on
  phones. An active view shows a dismissible chip beside the status pills.
- Marking a title completed records `finishedAt` (today, date-only); leaving `completed` clears it.
  A completed row without a date falls back to `updatedAt` for the Finished-this-year count.
- Theme is **Light, Dark or System**. System follows `prefers-color-scheme` live and says so in the
  dialog; it is not a third look.
- Five curated accents — Forest, Indigo, Plum, Clay, Ocean — plus Custom. The accent **tints the
  neutral surfaces** (page, cards, lines, muted text), not just actions.
- Accents are curated rather than arbitrary so contrast holds. A Custom colour keeps its hue and has
  its lightness adjusted until it clears 4.6:1 against the tinted surface and background; the dialog
  reports the measured ratio.
- Semantic status colours (reading amber, dropped red) stay fixed and do not follow the accent.
- Density is **Grid or Compact** (My list only). Responsive values live in CSS tokens with
  breakpoint overrides; no hard-coded one-off sizes.
- Preferences are **per device** in `localStorage` (`omnibus-theme`, `omnibus-accent`,
  `omnibus-accent-custom`, `omnibus-view`), applied before first paint by a head script.

**Consequences:**

- The design system is `apps/web/src/styles.css` (tokens, accent presets, tinted-surface blocks,
  responsive rules); appearance logic is `apps/web/src/appearance.ts` and
  `apps/web/src/AppearanceProvider.tsx`. `index.html` carries the no-flash script.
- My list loads all entry pages (cap 20), then filters (status, view, medium, search), sorts and
  counts on the client so status counts, views, the year card and the continue strip are accurate.
  Status changes patch in place, so cards never move.
- Completed dates are written by the client as `YYYY-MM-DD`; `GET /entries` serialises `startedAt`
  and `finishedAt` the same way, matching `openapi.yaml`.
- No UI framework or CSS-in-JS dependency; plain CSS plus data attributes on `<html>`.
- Account-level syncing of appearance and any server-side saved views stay open (not in v1).

---

## ADR-029 · Postgres-only runtime; Redis deferred

**Status:** accepted · supersedes the Redis parts of ADR-003 and ADR-019

**Context:** Redis did exactly two jobs: a 5-minute search response cache and sliding-window auth
rate limits. Sessions, email codes, titles, entries and imports were already in Postgres. A second
stateful service adds a container, a connection pool, a backup/restore question and a failure mode
for little benefit at the current (single-digit RPS, single API instance) scale.

**Decision:**

- **Postgres is the only datastore** in the running stack. No Redis service in compose or CI, no
  `REDIS_URL`.
- **Drop the search response cache.** Searches call the adapters directly until DB-first search
  (`docs/plans/search-catalog.md`) lands. Revisit a cache only on measured need.
- **Replace rate limits with Postgres fixed-window counters** in `rate_limits(key, window_start,
  count)`, one atomic `INSERT … ON CONFLICT DO UPDATE … RETURNING count`. Windows are epoch-aligned;
  `count > limit` denies with `retryAfter` to the end of the window. Rows older than a day are
  deleted opportunistically.
- Keep the `RateLimitService.hit(key, limit, windowSeconds)` signature and the **fail-closed** rule:
  if Postgres cannot answer, auth writes return `503 dependency_down`.
- Health reports `checks.database` only.

**Consequences:**

- Auth limits keep identical numbers but become fixed rather than sliding: a client can occasionally
  get two allowed requests across a window boundary. Accepted for v1.
- Rate-limit writes now count against Postgres; watch `rate_limits` churn if RPS grows.
- Repeat searches are slower (no cache) until the catalog plan ships.
- Reversal is an implementation swap behind the same interfaces: restore `REDIS_URL`, add a
  Redis-backed `RateLimitService`/cache, and supersede this ADR. Reintroduce Redis when more than one
  API instance needs shared counters/locks, rate-limit writes show up in Postgres load, or a hot
  search cache is needed again.
- Full plan: `docs/plans/drop-redis.md`.

---

## ADR-030 · Rename the catalog table from `works` to `titles`

**Status:** accepted · renames the table from ADR-001 and ADR-002; data and identifiers preserved

**Context:** `works` is the bibliographic term for an abstract creative work, but it reads like
labour, and the product and UI already say "title" everywhere (Discover cards, list rows, Wrapped
copy). The mismatch made the schema and the product speak different languages.

**Decision:**

- Table `works` → `titles`; facets `work_genres` / `work_countries` / `work_platforms` →
  `title_genres` / `title_countries` / `title_platforms`.
- `user_entries.work_id` → `title_id`; `import_rows.matched_work_id` → `matched_title_id`.
- Column `titles.title` stays `title` (the display string).
- Indexes, constraints and the identity sequence are renamed to match (`titles_*`, `*_title_id_*`).
- HTTP: `GET /api/works/{id}` → `GET /api/titles/{id}`; entry payloads take `titleId` or an inline
  `title` and return `Entry.title`.
- TypeScript: `WorkCandidate` → `TitleCandidate`, `Work` → `Title`, `WorkKind` → `TitleKind`,
  `WorksRepository` → `TitlesRepository`, and so on.
- Migration `0004_rename_works_to_titles.sql` is rename-only; no rows are copied or dropped.

**Consequences:**

- One vocabulary across schema, API, types and UI. `entry.title.title` is the one awkward read.
- The API path and `Entry.work` → `Entry.title` are breaking, but there are no external clients
  before launch.
- Historical ADRs keep their original wording and are marked as amended here. The `v1-original`
  tag and git history are untouched.
- Full sweep: schema, migrations, repositories, adapters, web contract, OpenAPI, Postman, specs,
  architecture and the codebase map.

---

## ADR-031 · Persist live search results write-through into `titles`

**Status:** accepted · phase 1 of `docs/plans/search-catalog.md`

**Context:** Every search calls TMDB, AniList and Open Library, then throws the normalised results
away. The same query pays the same upstream cost next time, and the catalog only grows when a user
adds a title. The plan keeps one `titles` table and makes it durable rather than a cache.

**Decision:**

- The live path **writes through**: `SearchService` dedupes the candidates and calls
  `TitlesRepository.upsertMany()` in one transaction (title rows + facets + freshness).
- Persist **before filters**, so a title returned by a source but excluded from this request still
  enters the catalog.
- Upserts are idempotent on `(source_id, external_id)`; facets are replaced, not merged; images stay
  hotlinked.
- `titles.fetched_at` and `titles.last_seen_at` land now, with a `search_queries` ledger, so phase 2
  can decide freshness without another migration.
- A failed write is logged as `catalog_write_failed` and the live results are still returned.
- There is no age-based deletion. Rows are removed only for upstream removal, merge/moderation.

**Consequences:**

- The catalog grows from real traffic without a worker or seeded dump.
- Every search now has one extra batch write; acceptable at the current scale, measured before any
  read path swaps in.
- Search still always fans out. DB-first reads, `mode`, quota and the ledger writes remain phase 2.
- `entries.upsertTitle()` stays as the single-candidate path used when adding from search.

---

## ADR-032 · Catalog-first search reads, behind `SEARCH_DB_FIRST`

**Status:** accepted · phase 2 of `docs/plans/search-catalog.md` · **narrowed by ADR-033** (flag and
auto gate replaced by an explicit `mode`; the catalog query and pagination remain)

**Context:** ADR-031 made live results durable, but every search still fans out. The catalog can
answer most repeat searches from Postgres long before a separate search engine or bulk seed is
justified. This must be reversible while it is new.

**Decision:**

- `SEARCH_DB_FIRST` (env, default `false`) enables catalog-first reads. Off means the live path from
  ADR-031, unchanged; it is the kill switch.
- The service queries `titles` with an `ILIKE '%q%'` trigram match on `title` / `original_title`,
  the requested kind/year/country/genre filters, similarity then popularity → `last_seen_at` → id
  ordering, and page/limit pagination.
- It reads the `search_queries` ledger by `query_key = sha256(normalised q + sorted filters)`.
- Return the catalog when `total >= SEARCH_AUTO_LIVE_MIN` (default 5) or the ledger is fresh.
  Otherwise run live, persist, and upsert the ledger.
- Freshness is 24 h for video/anime, 7 d for a books-only query, and 60 s for an empty result.
- Catalog responses have `sources: []` and `total` equal to the catalog count. A catalog read
  failure falls back to live and sets `partial: true`.
- `mode=auto|db|live`, response metadata (`canFetchLive`, `stale`, `dbCount`), quota and the UI
  button remain phase 3; the HTTP contract is unchanged in this phase.

**Consequences:**

- Repeat searches can answer in a few milliseconds with zero upstream calls.
- The flag lets one instance serve catalog-first while another stays live during rollout.
- Catalog ranking is a first pass: similarity + the existing `rankCandidates`, not a second search
  engine. Cursor pagination and a prune job are deferred.
- Because the ledger is query-level, freshness is one TTL per query, not per source.

---

## ADR-033 · Search has one explicit mode: catalog by default, `mode=live`

**Status:** accepted · narrows ADR-032 · part of phase 3 of `docs/plans/search-catalog.md`

**Context:** ADR-032 mixed two decisions behind one env flag: which store answers, and when to
spend provider quota. The product wants the catalog to be the ordinary answer and a live fetch to
be a deliberate, human-triggered action.

**Decision:**

- `GET /api/search` reads `titles` when `mode` is absent, empty, or `none`.
- `mode=live` is the only other accepted value: run the adapters, persist candidates before
  filters, and write the `search_queries` ledger. Any other value is `400`.
- `SEARCH_DB_FIRST` and `SEARCH_AUTO_LIVE_MIN` are removed. The auto gate and ledger freshness are
  gone; the ledger is an audit and future-prune record, not a fetch decision.
- A catalog read failure returns `503 catalog_unavailable`. Live failures keep `source_unavailable`.
- Discover searches the catalog on submit and offers a **Search providers** action for the explicit
  live fetch. Live results are appended by `source:externalId`, so catalog rows stay visible.
- Live quota, single-flight and signed-in-only enforcement remain open (phase 3).

**Consequences:**

- No provider call happens without an explicit action, so upstream cost is predictable.
- A brand-new query shows "Nothing in the catalog yet" until someone fetches live; the catalog
  grows from those deliberate fetches and from adds.
- The HTTP contract gains one query parameter; Postman is regenerated from OpenAPI.
- The UI needs a live affordance wherever catalog-only results are shown, not just Discover.

---

## ADR-034 · Live search is signed-in, rate-limited and single-flight

**Status:** accepted · completes the live half of phase 3 in `docs/plans/search-catalog.md`

**Context:** `mode=live` is the only path that spends provider quota, and it is a public `GET`.
Without a gate, a crawler or a double-click can trigger duplicate fan-outs. Catalog reads need to
stay public and free.

**Decision:**

- `mode=live` requires a valid `sid` session; missing/expired sessions get `401`
  (`unauthorized` / `session_expired`).
- Each user gets **10 live searches per hour**, fixed window, key `search-live:<userId>`, through
  the existing `RateLimitService` and `rate_limits` table. Exceeding it returns `429 rate_limited`
  with `Retry-After`. A failed upstream fetch still consumes the unit.
- Concurrent identical live requests share one in-process fan-out, keyed by the ledger key plus
  page and limit. The map is per API instance; a shared lock is deferred.
- The check lives in `LiveSearchPolicy` and runs in the controller **after** Zod validation, so an
  invalid request never consumes quota.
- Catalog reads do not resolve a session and do not touch the limiter.

**Consequences:**

- Live abuse is bounded without adding infrastructure or a migration.
- The limit is per process instance for single-flight and per database for quota; multiple
  instances still share the count but may duplicate one fan-out.
- Live tests must authenticate; the web app already only reaches Discover when signed in.
- Response metadata (`newCount`, `canFetchLive`, `stale`, `dbCount`) and `X-RateLimit-*` headers
  remain future work.

---

## ADR-035 · Sign-in throttles grow, then lock the address for two hours

**Status:** accepted · replaces the fixed 60-second resend cooldown

**Context:** the old policy let an address request a code, guess five times, and repeat
indefinitely: the code was burned, but nothing slowed the next request. The product wants a hard
stop after repeated wrong codes, with a wait long enough that guessing is pointless.

**Decision:**

- Requests grow a ladder keyed on codes **already sent in the last hour**: 60 s → 2 min → 5 min →
  15 min → 1 hour. A sixth code in the hour is refused outright.
- Ceilings: **5 codes per hour** and **10 per day** per address, plus 20 per hour per IP.
- The fifth wrong code burns the code and writes a **two-hour lockout** for the lowercased address
  in `auth_lockouts`. A live lockout refuses both `request` and `verify` with
  `429 sign_in_locked` and `Retry-After`; the message names the wait.
- The lockout is an absolute `locked_until` timestamp, not a counter: fixed windows cannot express
  "two hours from the last failure". Expired rows are deleted when read.
- Attempts stay capped at **5 per code**. There is no IP lockout, only the existing IP limits, so
  one abusive client cannot lock out a shared NAT.
- The email is sent **before** stored codes are invalidated, so a provider outage leaves the code
  the user already holds valid.

**Consequences:**

- Guessing is bounded: five attempts per delivered code, at most five codes per hour.
- Two hours is the ceiling. Longer lockouts are excluded on purpose; escalating beyond it needs a
  new ADR.
- Known trade-off: anyone who knows an address can lock it for two hours. Accepted for a small
  user base; revisit if it becomes a support problem (shorter cap or a recovery path).
- The lockout outranks the code, so a correct code during a lockout still returns `429`.

---

## ADR-036 · Sign-in codes are delivered by Resend

**Status:** proposed · implements OD-1 (provider). Swapping providers touches one file.

**Context:** public sign-in cannot depend on printing codes to a terminal, and the demo-inbox
idea was rejected: it weakens the flow and would need production gating. A transactional provider
with a free tier is enough for the user count expected at launch.

**Decision:**

- `EMAIL_PROVIDER` gains `resend`; `console` stays the default for local work and tests.
- The transport is a plain `fetch` POST to `https://api.resend.com/emails` — no SDK, no new
  dependency — with a 10-second timeout.
- A rejected or unreachable provider returns `503 email_unavailable`. Because nothing is stored
  before the send, a failure cannot leave the user with a code nobody received.
- Boot fails if `EMAIL_PROVIDER=resend` without `RESEND_API_KEY` and `EMAIL_FROM`.
- From address is a verified subdomain (`login@omnibus.app`), with SPF, DKIM and DMARC before
  launch.

**Consequences:**

- Real accounts work as soon as the key and domain exist; nothing else changes.
- Bounce and complaint webhooks, a suppression list and provider rotation are deferred.
- The sending domain and DNS records are still a human task (`TODO.md`).

---

## Accepted decisions

| ID | Title | Status | Blocking? |
|---|---|---|---|
| OD-1 · Transactional email provider · accepted: Resend (ADR-036) · Context: Passwordless email auth requires a transactional email provider for public launch. `EMAIL_PROVIDER=resend` posts to the Resend REST API behind the existing `EmailService` interface; `console` stays the default for local work. Remaining human tasks: API key and a verified sending subdomain. · | — |
| OD-2 · Hosting provider and region | — | Public launch |
| OD-3 · Public domain (name settled: Omnibus, ADR-026) · accepted · Context: Product name settled as "Omnibus" per ADR-026. Domain domain half (omnibus.app) is placeholder OD-3. · | Yes |
| OD-4 · License for the new code | — | Public release |
| OD-5 · Share-image renderer · Wrapped | No |
| OD-6 · Analytics vendor | — | Metrics |
| OD-7 · `titles.id` bigint vs uuid · No |
| OD-8 · Import in v1 or v1.1 · No |
| OD-9 · Multiple profiles per account · No |
| OD-10 · Season/episode sub-model · No |

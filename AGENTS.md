# AGENTS.md

Orientation for any agent (or human) opening this repository for the first time. Read this file
before touching anything else.

---

## 1. What this repository is

**Omnibus** is a multi-user tracker for movies, series, anime, books, manga and dramas/cartoons,
with accounts, Postgres and a real API.

It is a **public fork of a friend's project** with written permission (see §9). The original
single-user static site and its Python pipeline have been removed from the working tree; they
remain recoverable from git history and the `v1-original` tag. Keep the history and the tag.

The rewrite replaces the application, so the old app is not maintained or run from this repo.

---

## 2. Current state — read this before doing anything

**Part 0 (docs) is frozen. M1–M6 are in place; M7 (Wrapped/stats/filters) has not started.**

- ✅ Done: product plan, architecture diagrams, specs, SQL schema, OpenAPI contract.
- ✅ Done (M1): pnpm monorepo, shared Zod schemas, NestJS-on-Fastify API, `GET /api/health`,
  Postgres migration + seed, CI workflow.
- ✅ Done (M2): `apps/api/src/adapters` (TMDB, AniList, Open Library), `GET /api/search` with
  fan-out, dedupe, filters, ranking, partial results and write-through persistence into `titles`
  (ADR-031), `GET /api/titles/{id}`. DB-first reads are phase 2 of `docs/plans/search-catalog.md`.
- ✅ Done (M3): passwordless email auth — request/verify/logout/me, HMAC-hashed codes, cookie
  sessions, Postgres fixed-window rate limits (fail closed), Origin checks, console email transport.
- ✅ Done (M4): entries CRUD — list/create/get/update/delete, cursor pagination, candidate upsert.
- ✅ Done (M5): Vite + React web app — sign-in, list, status changes, Discover search, add-to-list.
  The interface is **Shelf** (ADR-028): sidebar shell, light/dark/system theme, accent-tinted
  surfaces, grid/compact density. Directions explored under `design/explorations/`.
- ✅ Done (M6): import job records — create/list/get with session ownership (no worker yet).
- ⛔ Not started: import workers (MAL/Goodreads/Letterboxd parsing), Wrapped, stats, filters.

### Hard rule

> Work only inside the current milestone unless the user widens the scope. The skeleton existing
> does not mean the web app, auth, adapters or entries can start on their own.

When in doubt, update the docs first (see §8).

---

## 3. Directory map

| Path | What it is | Status |
|---|---|---|
| `design/` | Omnibus UI mockups (`design/mockups/`) and the chosen direction (`design/explorations/shelf/`) | Written |
| `docs/product-plan/` | The thinking layer: 10 chunks, **no code** | Written |
| `docs/product-architecture/` | Diagram layer: Mermaid, mirrors plan numbering | Written |
| `docs/product-specs/` | The build contract: schemas, API, specs | Written |
| `docs/product-specs/db/` | Executable SQL (`schema.sql`, `seed-sources.sql`) | Written |
| `docs/product-specs/openapi.yaml` | Machine-readable HTTP contract | Written |
| `docs/plans/` | Working implementation plans (not yet contract); each ends with open decisions | Draft |
| `apps/api/` | NestJS on Fastify — health, search, titles, auth, entries, imports, config, problem+json, DB pool | Exists (M1–M6) |
| `apps/api/src/shared/` | Zod schemas and the types inferred from them | Exists (M1) |
| `apps/api/src/adapters/` | TMDB, AniList, Open Library adapters | Exists (M2) |
| `apps/api/db/` | Applied migrations and source seed | Exists (M1) |
| `infra/` | Local Postgres compose | Exists (M1) |
| `apps/api/scripts/migrate.ts`, `seed.ts` | TypeScript DB operator tasks | Exists (M1) |
| `apps/api/scripts/generate-postman.ts` | Regenerates the Postman collection from OpenAPI | Exists |
| `apps/api/scripts/backfill-anilist-titles.ts` | Refreshes stored AniList titles to the English-first preference | Exists |
| `.github/workflows/ci.yml` | Typecheck, test, build, migrate | Active |
| `apps/web/` | Vite + React + TS web app | Exists (M5) |
| `apps/worker/` | Imports, cleanup, images | **Does not exist yet** |

Current layout (M1–M6):

```
apps/api            NestJS + Fastify + TS        exists
  src/shared        Zod schemas + shared types   exists
  src/adapters      TMDB, AniList, Open Library  exists
  db/               migrations + seed            exists
  scripts/          TypeScript operator CLIs     exists (migrate, seed, postman, backfill)
apps/web            Vite + React + TS            exists
apps/worker         imports, cleanup, images     planned
design/             Omnibus UI mockups           exists
docs/               plan, architecture, specs    exists
infra/              deployment + compose         partially (compose)
```

---

## 4. The documentation pack

Three layers, each with a different job:

| Layer | Answers | Rule |
|---|---|---|
| `docs/product-plan/` | **Why** and what | High-level only, **no code blocks** |
| `docs/product-architecture/` | **Roughly how** | Diagram-first, Mermaid |
| `docs/product-specs/` | **Exactly what** | Concrete: tables, endpoints, limits, states |

Start at:

1. `docs/product-plan/00-index.md`
2. `docs/product-architecture/00-index.md`
3. `docs/product-specs/00-index.md`
4. `docs/product-specs/11-decision-log.md`
5. `docs/product-architecture/10-codebase-map.md` — living, code-accurate map

### HTTP contract artefacts (one source of truth)

- `docs/product-specs/openapi.yaml` is the **authoritative HTTP contract**. Never edit a derived
  artefact instead of it.
- `docs/api/omnibus.postman_collection.json` is a **generated** collection derived from that
  contract. Regenerate it with `pnpm api:postman` whenever `openapi.yaml` changes. **Never
  hand-edit it.**
- Swagger UI / Redoc are only *viewers* of `openapi.yaml`; they are not a second contract to keep
  in sync. If a viewer is added, it must render the committed `openapi.yaml`, not code-generated
  metadata.

### Living codebase map (must mirror the code)

`docs/product-architecture/10-codebase-map.md` is a **living mirror of the implementation**: it
describes the tables, external API calls, response processing and FE↔BE flows **as they actually
exist in code**, not as designed. It must stay in sync at all times.

- When code changes storage, HTTP endpoints, adapters, response processing, or FE↔BE interaction,
  update that file **in the same change**.
- If it disagrees with the code, the **code wins** — the map is stale and must be corrected.
- Known gaps between spec and code are recorded in the map's "Known gaps" section; keep that list
  current too.

### Source of truth order

When documents disagree, the more specific wins:

1. `docs/product-specs/db/schema.sql` — storage
2. `docs/product-specs/openapi.yaml` — HTTP contract
3. `docs/product-specs/04-auth-spec.md` — auth behaviour
4. `docs/product-specs/05-search-and-sources.md` — search behaviour
5. `docs/product-architecture/` — diagrams
6. `docs/product-plan/` — intent

If you change an earlier layer, update the later ones in the same change.

---

## 5. Decisions already made (do not silently reverse)

- **Media model:** one `titles` table, coarse `kind` (`movie`, `series`, `anime`, `book`, `manga`)
  plus attributes (`origin_country`, `original_language`, `genres`, `platform`). No separate
  "Turkish drama" or "K-drama" types.
- **Stack:** Vite + React + TypeScript, Node + NestJS (Fastify adapter) + TypeScript, Postgres,
  Zod. **Postgres is the only datastore; Redis is deferred** (ADR-029).
- **Auth:** passwordless email only. Six-digit code, hashed at rest, 10-minute expiry, single use,
  5 attempts, rate limited. Server-side session in an `HttpOnly`/`Secure`/`SameSite=Lax` cookie.
  **No passwords, no Google/social login, no phone number.**
- **Guests:** may search and browse. Adding requires sign-in and writes straight to Postgres.
  **No `localStorage` guest draft.**
- **Status vocabulary:** `planned`, `watching`, `reading`, `completed`, `on_hold`, `dropped`.
- **Portability:** plain SQL, no DB triggers, no Postgres-only types in core tables. SQLite/OPFS
  local-first is a future mode, not v1.
- **v1 sources:** TMDB (non-anime video), AniList (anime/manga), Open Library (books).
- **Repo:** fork with written permission, tag the original `v1-original`, credit the author. No
  license is inherited.

Full rationale: `docs/product-specs/11-decision-log.md`.

---

## 6. Conventions

### Documents

- `product-plan/` files contain **no code blocks** (not even illustrative ones).
- `product-architecture/` files are diagram-first; Mermaid for all diagrams.
- Numbered filenames stay aligned across plan, architecture and specs.
- Prefer diagrams and tables over prose.
- The product name is **Omnibus** (ADR-026). `omnibus` lowercase is the code form: npm scope,
  database, role and container prefixes.

### Code (when it exists)

- TypeScript strict mode; no `any` in exported surfaces.
- Zod for all external input; unknown fields rejected.
- `camelCase` in JSON, `snake_case` in SQL; map in the repository layer.
- Errors are RFC 9457 problem details (`application/problem+json`).
- IDs serialised as strings in JSON.
- No secrets in the repo; configuration is environment variables only.
- Parameterised SQL only.
- API is NestJS on the Fastify adapter, organised by feature module (auth, users, titles, search,
  entries, imports, wrapped, health). Use `nestjs-zod` for DTOs; do not add a second validation
  library. Controllers stay thin; services hold behaviour; repositories hold SQL.
- Two applications only: all backend code lives under `apps/api` (including `src/shared`,
  `src/adapters`, `db/` and `scripts/`); `apps/web` is the frontend and talks HTTP only. Its
  type-only mirror of the contract shapes is `apps/web/src/contract.ts`.
- Keep `openapi.yaml` authoritative. Generated NestJS OpenAPI metadata is diffed against it in CI.
- The worker is plain Node; it reuses the API's schemas and services but not NestJS.

---

## 7. Running things

### New stack (exists, M1)

Prerequisites: Node 20+, pnpm via corepack, Docker.

```bash
pnpm install
cp .env.example .env
pnpm db:up            # Postgres via infra/docker-compose.yml
pnpm db:migrate       # apply apps/api/db/migrations
pnpm db:seed          # source registry
pnpm dev              # API only → http://localhost:3001/api
pnpm --filter web dev # web app → http://localhost:5173 (separate terminal)
curl http://localhost:3001/api/health
```

The root `pnpm dev` starts **only the API**. Sign-in uses the console email transport: request a
code in the UI and read it from the API terminal output (`[console email] … code=…`).

Checks:

```bash
pnpm build
pnpm typecheck
pnpm test
```

---

## 8. What to do when asked to change something

1. Identify which layer it belongs to (plan / architecture / spec / code).
2. If it is a **decision**, record it in `docs/product-specs/11-decision-log.md` first.
3. If it touches storage, update `docs/product-specs/db/schema.sql` and
   `docs/product-specs/02-database-schema.md` together.
4. If it touches HTTP, update `docs/product-specs/openapi.yaml` and
   `docs/product-specs/03-api-contract.md` together, then run `pnpm api:postman` to regenerate
   the Postman collection.
5. If it touches auth, search, import or UX, update the matching spec.
6. Update `docs/product-architecture/10-codebase-map.md` if the change alters tables, endpoints,
   adapters, response processing, or FE↔BE flows (it must mirror the code at all times).
7. Only then change code, and only inside the current milestone.

**Definition of ready to code** (per feature): endpoint in OpenAPI, tables/indexes in SQL, states
and failure modes listed, tests described, analytics events listed, no open P0 decision.

---

## 9. Legal and attribution

- The original repo is **not owned by this project** and carries **no inherited license**.
- The project is a public fork: `adarsh27april/omnibus`, forked from
  `Architkumar13/myanimelist` with written permission. The original state is tagged
  `v1-original`, and the README carries the origin/credit section.
- The UI still needs the author credit and the TMDB attribution before a public launch.
- Do **not** add a license to the new code without the user deciding one.
- Keep any permission correspondence with the project records.

---

## 10. Open decisions (non-blocking for local work, blocking for launch)

| Question | Status |
|---|---|
| Transactional email provider (Resend / Postmark / SES) and sending domain | Open |
| Hosting provider and region | Open |
| Package manager (pnpm proposed) and ORM (Drizzle proposed) | Proposed |
| Share-image renderer (Satori + resvg proposed) | Proposed |
| Public domain (name settled: Omnibus) | Open |
| License for the new code | Open |
| Import in v1 vs v1.1 | Open |
| Multiple profiles per account | Open |
| Season/episode sub-model | Open |

Do not resolve these silently; ask the user or record a proposal in the decision log.

Your own action list (credentials, launch choices) is maintained in `TODO.md`.

---

## 11. Quick reference

| Need | Go to |
|---|---|
| How the code actually works (living map, keep in sync) | `docs/product-architecture/10-codebase-map.md` |
| Why we are building this | `docs/product-plan/01-vision-and-principles.md` |
| Media model | `docs/product-plan/02-data-model.md` |
| ER diagram | `docs/product-architecture/02-data-model.md` |
| Tables and indexes | `docs/product-specs/02-database-schema.md` |
| Executable DDL | `docs/product-specs/db/schema.sql` |
| Endpoints (authoritative contract) | `docs/product-specs/openapi.yaml` |
| Run API requests (generated; `pnpm api:postman`) | `docs/api/omnibus.postman_collection.json` |
| Auth flow | `docs/product-specs/04-auth-spec.md` |
| Search behaviour | `docs/product-specs/05-search-and-sources.md` |
| Import formats | `docs/product-specs/06-import-and-seed.md` |
| Screens and states | `docs/product-specs/08-ux-flows-and-states.md` |
| Tests | `docs/product-specs/09-testing-strategy.md` |
| Decisions | `docs/product-specs/11-decision-log.md` |
| Launch | `docs/product-specs/12-release-and-cutover.md` |

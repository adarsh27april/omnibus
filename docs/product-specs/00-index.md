# Product Specs — Pre-Development Pack

Companion to `docs/product-plan/` (the thinking layer) and `docs/product-architecture/` (the
diagram layer). This folder is the **build contract**: the things that must be decided and written
down before code is written.

If the plan answers *why* and the architecture answers *roughly how*, these specs answer
*exactly what*: tables, endpoints, payloads, states, limits, failure modes and acceptance tests.

## Document map

| # | Document | Answers |
|---|---|---|
| 00 | This index | What exists, what is decided, what still blocks development |
| 01 | System and deployment | Runtime topology, environments, config, CI/CD, backups |
| 02 | Database schema | Tables, columns, constraints, indexes, portability |
| — | `db/schema.sql` | Executable Postgres DDL (authoritative) |
| — | `apps/api/db/seed-sources.sql` | Source registry seed data |
| 03 | API contract | Conventions, errors, pagination, idempotency |
| — | `openapi.yaml` | Machine-readable OpenAPI 3.0 contract |
| 04 | Auth spec | Passwordless email flow, codes, sessions, abuse limits |
| 05 | Search and sources | Adapter interface, candidate shape, ranking, cache, failures |
| 06 | Import and seed | MAL/Goodreads/Letterboxd formats, matching, idempotency |
| 07 | Non-functional requirements | Performance, availability, security, privacy, a11y, ops |
| 08 | UX flows and states | Screens, flows, empty/loading/error states, copy |
| 09 | Testing strategy | Unit, integration, contract, E2E, load, CI gates |
| 10 | Analytics events | Event taxonomy and funnel definitions |
| 11 | Decision log | ADRs for every choice made so far |
| 12 | Release and cutover | Milestones, promotion, launch checklist, rollback |

## Working plans

Implementation plans that are not yet part of the contract. Each one ends with open decisions; once
those are settled the behaviour moves into the numbered specs above and the plan becomes the
delivery checklist.

| Document | Covers |
|---|---|
| `docs/plans/search-catalog.md` | Persist source search results in Postgres and search the DB before fanning out |

## Source of truth order

When documents disagree, the more specific one wins:

1. `db/schema.sql` for storage.
2. `openapi.yaml` for the HTTP contract.
3. `docs/product-specs/04-auth-spec.md` for auth behaviour.
4. `docs/product-specs/05-search-and-sources.md` for search behaviour.
5. `docs/product-architecture/` for diagrams.
6. `docs/product-plan/` for intent.

If a change touches an earlier layer, update the later one in the same change.

## Readiness checklist

### Decided

- Product scope, media model and status vocabulary.
- Stack: Vite + React + TS, Node + NestJS (Fastify adapter) + TS, Postgres, Zod. Postgres-only
  runtime; Redis is deferred (ADR-029).
- Auth: passwordless email code, no Google, no password, no phone.
- No guest draft; search is public, writes require a session.
- Fork the friend's repo with written permission; monorepo layout.
- Sources for v1: TMDB, AniList, Open Library.

### Drafted here, under review as the build proceeds

- Database DDL and migration strategy.
- OpenAPI contract and error model.
- Auth rate limits, code lifetime and session rules.
- Search ranking, timeouts and cache policy.
- Import matching rules and idempotency.
- NFR budgets and launch gates.

### Still open (non-blocking for local development)

- Transactional email provider (Resend / Postmark / SES) and sending domain.
- Hosting provider and region for the API and Postgres.
- Package manager: pnpm (in use since M1); ORM still open (Drizzle proposed).
- Share-image rendering approach (Satori + resvg proposed).
- Public product name and domain.
- License for the new code (none inherited).

### Blocking before public launch

- Email deliverability: SPF, DKIM, DMARC, warmed sending domain.
- Privacy policy, terms and account deletion/export.
- Backups tested by an actual restore.
- Load test at the target peak.
- Rollback rehearsed.

## Build status

Part 0 (docs) frozen; Part 1 (M1 skeleton) verified locally on 2026-11-25.

| Area | State | Evidence |
|---|---|---|
| Docs pack | frozen | plan, architecture, specs, SQL, OpenAPI |
| Monorepo | done | pnpm workspaces, strict TS, `pnpm build` |
| Shared schemas | done | `apps/api/src/shared`, 17 unit tests |
| API skeleton | done | NestJS on Fastify, `GET /api/health` |
| Error model | done | problem+json filter, 404 e2e test |
| Database | done | 13 tables, idempotent migrate + seed |
| CI | active | `.github/workflows/ci.yml` |
| Web app, adapters, auth, entries | done (M2–M5) | search, passwordless auth, entries CRUD, Vite UI |
| Imports | partial (M6) | job records only; no worker yet |

Verified locally: `pnpm build`, `pnpm typecheck`, `pnpm test` (74 tests), `pnpm db:migrate` twice,
`pnpm db:seed`, and `GET /api/health` returning
`{"status":"ok","version":"0.1.0","checks":{"database":"ok"}}`.

## Definition of ready to code

A feature may start only when all of these are true:

- Its endpoint exists in `openapi.yaml` and validates.
- Its tables and indexes exist in `docs/product-specs/db/schema.sql` and in a
  `apps/api/db/migrations` file.
- Its states and failure modes are listed in the relevant spec.
- Its acceptance tests are written in `docs/product-specs/09-testing-strategy.md` terms.
- Its analytics events, if any, are in `docs/product-specs/10-analytics-events.md`.
- No P0 decision in `docs/product-specs/11-decision-log.md` is still open.

## How an agent should use this pack

1. Read `/AGENTS.md` first.
2. Read `00-index.md` (this file).
3. Read the spec for the area being changed.
4. Change the spec before changing code.
5. Keep the OpenAPI file and SQL schema in sync with the implementation.

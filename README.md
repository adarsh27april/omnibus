# Omnibus

A multi-user tracker for films, series, anime, books and manga. One list, one search, one API.

> **Origin and attribution.** This repository is a public fork of
> [Architkumar13/myanimelist](https://github.com/Architkumar13/myanimelist), originally by
> **Archit Kumar** (@Architkumar13), and is reused with written permission to build **Omnibus**.
> The untouched original is preserved by the [`v1-original`](/releases/tag/v1-original) tag and the
> GitHub fork link; the old static site and its Python pipeline are no longer in the working tree.
> The parent repository has no license file, so no license is inherited; the license for the new
> code is still undecided (see `docs/product-specs/11-decision-log.md`).

## Status

Milestones M1–M6 are in place: monorepo, search, passwordless auth, entries CRUD, the web app and
import job records. Import workers (MAL / Goodreads / Letterboxd), Wrapped, stats and filters are
not built yet. The living status is in `docs/product-architecture/10-codebase-map.md` §9.

## Layout

| Path | What it is |
|---|---|
| `apps/api` | NestJS on the Fastify adapter — auth, search, titles, entries, imports, health |
| `apps/api/src/shared` | Zod schemas and the types inferred from them (the API contract) |
| `apps/api/src/adapters` | TMDB, AniList and Open Library adapters |
| `apps/api/db` | Applied SQL migrations and the source seed |
| `apps/api/scripts` | Operator CLIs (migrate, seed, Postman, AniList title backfill) |
| `apps/web` | Vite + React + TypeScript app — sign-in, list, Discover |
| `infra` | Local Postgres compose file |
| `docs` | Product plan, architecture and build specs |
| `design` | Omnibus UI mockups |
| `apps/worker` | Planned: import workers, cleanup, images |

## Run locally

Prerequisites: Node 20+, pnpm via corepack, Docker.

```bash
pnpm install
cp .env.example .env
pnpm db:up            # Postgres
pnpm db:migrate
pnpm db:seed

pnpm dev               # API → http://localhost:3001/api
pnpm --filter web dev  # web app → http://localhost:5173 (second terminal)
```

Open `http://localhost:5173`, enter any email, and read the six-digit code from the API terminal
(the local email transport logs `[console email] … code=…`).

`TMDB_API_KEY` is optional but needed for films and web series; without it the search source reports
`tmdb: disabled` and only anime, manga and books are returned. AniList and Open Library need no key.

```bash
curl http://localhost:3001/api/health
```

## Checks

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm api:postman        # regenerate the Postman collection from openapi.yaml
```

## Documentation

Start at `docs/product-plan/00-index.md`, `docs/product-architecture/00-index.md` and
`docs/product-specs/00-index.md`.

- HTTP contract: `docs/product-specs/openapi.yaml` (authoritative)
- Generate/run requests: `docs/api/omnibus.postman_collection.json`
- How the code actually works: `docs/product-architecture/10-codebase-map.md`
- Decisions: `docs/product-specs/11-decision-log.md`
- Human action list: `TODO.md`

## Data sources

TMDB (films and series), AniList (anime and manga) and Open Library (books). Each adapter returns the
same normalised `TitleCandidate`, and failures are reported per source instead of failing the whole
search. Live results are written through to the Postgres `titles` catalog (ADR-031); DB-first reads
are the next phase in `docs/plans/search-catalog.md`.

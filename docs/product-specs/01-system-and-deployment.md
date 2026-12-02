# 01 — System and Deployment

Companion to `docs/product-architecture/00-index.md`. This document fixes the runtime topology, the
environments, the configuration surface and the operational baseline.

## Context (C4-style)

```mermaid
flowchart LR
  U[Person<br/>browser] --> APP[Omnibus web app]
  APP --> API[Omnibus API]
  API --> DB[(Postgres)]
  API --> RD[(Redis)]
  API --> MAIL[Email provider]
  API --> TMDB[TMDB]
  API --> AL[AniList]
  API --> OL[Open Library]
  API --> GB[Google Books<br/>optional]
  OPS[Operator] --> CI[CI/CD]
  CI --> APP
  CI --> API
  OPS --> OBS[Logs · metrics · traces]
  API --> OBS
```

## Containers

```mermaid
flowchart TB
  subgraph Edge
    CDN[CDN / static host]
    PROXY[Reverse proxy<br/>TLS · /api routing]
  end

  subgraph App
    WEB[Static web bundle<br/>Vite build]
    API[API container<br/>NestJS + Fastify adapter]
    WORKER[Worker process<br/>imports · cleanup · images]
  end

  subgraph Data
    PG[(Postgres)]
    REDIS[(Redis)]
    OBJ[(Object storage<br/>share images)]
  end

  subgraph ThirdParty
    MAIL[Email provider]
    SRC[TMDB · AniList · Open Library]
  end

  U[Browser] --> CDN --> WEB
  U --> PROXY --> API
  API --> PG
  API --> REDIS
  API --> MAIL
  API --> SRC
  API --> OBJ
  WORKER --> PG
  WORKER --> REDIS
  WORKER --> OBJ
  WORKER --> MAIL
```

Design rules:

- **Same origin.** The web app and API are served from one host; `/api` is proxied to the API
  container. This keeps the session cookie first-party and removes CORS from the critical path.
- **Static web.** The Vite build is plain files; it can live on any CDN.
- **Stateless API.** All state is in Postgres, Redis or object storage, so the API scales
  horizontally.
- **Separate worker.** Imports, code cleanup and share-image rendering must not block request
  handlers.

## Backend framework (NestJS)

The API is built with **NestJS on the Fastify adapter** (`@nestjs/platform-fastify`). Fastify keeps
the runtime lean; NestJS adds the structure the project needs: modules, dependency injection,
guards, pipes, filters and interceptors.

```mermaid
flowchart TB
  REQ[HTTP request] --> MW[Fastify adapter]
  MW --> G[Guards<br/>rate limit · session]
  G --> P[Pipes<br/>Zod validation]
  P --> CTRL[Controller]
  CTRL --> SVC[Service]
  SVC --> REPO[Repository]
  SVC --> ADP[Source adapters]
  REPO --> PG[(Postgres)]
  SVC --> RD[(Redis)]
  SVC -. failure .-> F[Exception filter<br/>problem+json]
```

Feature modules under `apps/api/src/modules/`:

| Module | Responsibility |
|---|---|
| `auth` | code request/verify, sessions, logout, me |
| `users` | profile, export, delete |
| `works` | work detail, upsert |
| `search` | fan-out, cache, ranking |
| `entries` | CRUD over user entries |
| `imports` | job intake and status |
| `wrapped` | aggregates and stats |
| `health` | liveness and dependency checks |

Cross-cutting code lives in `apps/api/src/common/`: the rate-limit and session guards, the Zod pipe
(`nestjs-zod`), the problem-details exception filter, a request-id/logging interceptor, and the
config loader.

Rules:

- Controllers do HTTP only; services hold behaviour; repositories hold SQL.
- Zod schemas from `apps/api/src/shared` are the DTOs. Do not add a second validation library.
- The route surface must match `openapi.yaml`. Use `@nestjs/swagger` + `nestjs-zod` to emit a spec
  and diff it in CI; the committed `openapi.yaml` stays authoritative.
- The worker stays a plain Node process and shares the API's schemas/services; it does not need NestJS.
- `main.ts` enables the Fastify adapter, cookie handling, secure headers and request ids, and does
  not enable CORS (the deployment is same-origin).
- Decorators require `experimentalDecorators` and `emitDecoratorMetadata`; import `reflect-metadata`
  once at bootstrap.

## Environments

| Environment | Purpose | Data | Who can access |
|---|---|---|---|
| Local | Development | Seeded fixtures, disposable | Developer |
| Preview | Per-PR smoke test | Synthetic | Team |
| Staging | Release rehearsal | Anonymised copy or synthetic | Team |
| Production | Users | Real | Public |

Rules:

- No production data in local or preview.
- Staging may use an anonymised dump only with a documented process.
- Every environment has its own credentials. Never share keys across environments.

## Configuration surface

All configuration is environment variables. Secrets are never committed and never shipped to the
browser.

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `development`, `test`, `production` |
| `APP_ORIGIN` | yes | Public origin, used for cookies and links |
| `PORT` | yes | API listen port |
| `DATABASE_URL` | yes | Postgres connection string |
| `REDIS_URL` | yes | Cache and rate-limit store |
| `SESSION_SECRET` | yes | HMAC key for hashing session tokens |
| `CODE_SECRET` | yes | HMAC key for hashing email codes |
| `EMAIL_PROVIDER` | yes | `resend`, `postmark` or `ses` |
| `EMAIL_API_KEY` | yes | Provider key |
| `EMAIL_FROM` | yes | Verified sender, e.g. `login@omnibus.app` |
| `TMDB_API_KEY` | yes | Server-only |
| `ANILIST_URL` | no | Defaults to public GraphQL endpoint |
| `OPENLIBRARY_URL` | no | Defaults to public API |
| `GOOGLE_BOOKS_API_KEY` | no | Optional source |
| `SENTRY_DSN` | no | Error reporting |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | no | Traces and metrics |
| `SHARE_IMAGE_BUCKET` | no | Object storage for Wrapped images |

Startup must fail fast if a required variable is missing or malformed.

## CI/CD pipeline

```mermaid
flowchart LR
  PR[Pull request] --> LINT[Lint + typecheck]
  LINT --> UNIT[Unit tests]
  UNIT --> INT[Integration tests<br/>Postgres + Redis]
  INT --> CONTRACT[OpenAPI + schema validation]
  CONTRACT --> BUILD[Build web + api]
  BUILD --> PREVIEW[Preview deploy]
  PREVIEW --> E2E[Playwright smoke]
  E2E --> MERGE[Merge to main]
  MERGE --> STAGING[Deploy staging]
  STAGING --> MIGRATE[Run migrations]
  MIGRATE --> PROD[Manual approval → production]
```

Gates:

- No merge with failing tests, lint or typecheck.
- Migrations are forward-only and reviewed like code.
- Production deploy requires a green staging run and a named approver.

## Migrations

- One migration tool (Drizzle Kit proposed) generates plain SQL files.
- Migrations are committed, ordered and immutable once applied to staging.
- Use expand/contract for destructive changes: add, backfill, switch reads, then remove.
- Every migration has a tested rollback note (even if rollback is a forward fix).

## Backups and recovery

| Item | Target |
|---|---|
| Postgres backup | Nightly full + continuous WAL if the provider supports PITR |
| RPO | 24 hours minimum; 1 hour with PITR |
| RTO | 4 hours |
| Restore drill | Quarterly, on staging |
| Object storage | Versioning on; lifecycle rule for old share images |
| Redis | Not backed up; it is a cache |

## Observability

- **Logs:** structured JSON (pino), request id on every line, no secrets or email bodies.
- **Metrics:** request rate, error rate, p50/p95/p99 latency, DB pool saturation, cache hit rate,
  email send failures, source adapter error rate.
- **Traces:** OpenTelemetry across HTTP → service → adapter → DB.
- **Alerts:** 5xx rate, p95 latency, login failure spike, email bounce rate, backup failure,
  certificate expiry.

## Capacity assumptions (v1)

| Dimension | Assumption |
|---|---|
| Monthly active users | 1,000 |
| Stored works | 100,000 |
| Stored entries | 500,000 |
| Peak API requests | 50 req/s |
| Search cache hit rate | > 60% |
| Postgres size | < 5 GB |

These are planning numbers, not limits. Revisit after launch.

## Security baseline

- TLS everywhere; HSTS.
- Secure headers: `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`.
- Same-origin cookies; no tokens in `localStorage`.
- Rate limits at the edge and in the API.
- Dependency audit in CI; no known critical vulnerabilities at release.
- Least-privilege database roles: the API does not own the schema.

## Open decisions

- Hosting provider and region.
- Whether the worker runs as a separate service or a background queue in the API.
- Object storage provider for share images.
- Log and trace retention windows.

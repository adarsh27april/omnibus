# Drop Redis — Postgres is the only datastore

**Status:** implemented · **Scope:** runtime infrastructure only · **Date:** 2026-12-08
**Related:** ADR-019 (superseded by ADR-029), `01-system-and-deployment.md`, `04-auth-spec.md`,
`05-search-and-sources.md`, `10-codebase-map.md`

> **In one line:** delete the search response cache, move auth rate-limit counters into Postgres,
> and run the stack with one datastore.

---

## 1. Goal

One datastore in the running system for v1. Postgres already holds sessions, email codes, titles,
entries and imports. Redis only added a cache and rate-limit counters, so keeping a second
stateful service buys little at the current scale and costs an extra container, connection pool,
backup decision and failure mode.

## 2. Current usage (before)

| Job | Where | Behaviour |
|---|---|---|
| Search response cache | `apps/api/src/modules/cache/cache.service.ts` | 5-minute TTL (`search:v1:<sha256>`), 60 s for empty results. Failures fall through to live calls. |
| Auth rate limits | `apps/api/src/modules/auth/rate-limit.service.ts` | Sliding-window sorted sets (`auth:req:*`, `auth:verify:*`, `auth:session:*`). Fail closed → `503 dependency_down`. |
| Health | `apps/api/src/modules/health/health.service.ts` | Reported `checks.redis` as `ok` / `down` / `not_configured`; never took the API down. |

Nothing else uses Redis. It is never a source of truth (ADR-019).

## 3. Target architecture

```mermaid
flowchart LR
  U[Browser] -->|/api| API[API server<br/>NestJS on Fastify]
  API --> PG[(Postgres<br/>catalog · users · entries · imports<br/>sessions · email codes · rate_limits)]
  API --> MAIL[Email provider]
  API --> SRC[TMDB · AniList · Open Library]
  ETL[Operator scripts] --> PG
```

One datastore, no cache tier. Health reports only `checks.database`.

## 4. New `rate_limits` table

```sql
CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX rate_limits_window_start_idx ON rate_limits (window_start);
```

Fixed window, one row per `(key, window)`:

```sql
INSERT INTO rate_limits (key, window_start, count)
VALUES ($1, $2, 1)
ON CONFLICT (key, window_start)
DO UPDATE SET count = rate_limits.count + 1
RETURNING count;
```

- `window_start` is `now` floored to the requested window length (epoch-aligned), so every request
  computes it in one expression and the upsert is atomic.
- `count > limit` denies and returns `retryAfter` = seconds until `window_start + window`.
- The service deletes rows older than one day opportunistically (roughly one hit in 100) so the
  table stays tiny without a scheduler.
- Failures throw the existing `503 dependency_down` response, so auth still fails **closed**.

## 5. Code changes

| File | Change |
|---|---|
| `apps/api/db/migrations/0003_rate_limits.sql` | New table + index (mirrored in `db/schema.sql`). |
| `apps/api/src/modules/auth/rate-limit.service.ts` | Redis client → `DbService.query` fixed-window upsert; same `hit(key, limit, windowSeconds)` signature and fail-closed 503. |
| `apps/api/src/modules/cache/` | Deleted (`cache.module.ts`, `cache.service.ts`). |
| `apps/api/src/modules/search/search.service.ts` | No cache read/write; adapters are called directly until DB-first search lands. |
| `apps/api/src/modules/health/health.service.ts` | `checks.database` only; `down` → `down`, `not_configured` → `degraded`. |
| `apps/api/src/app.module.ts` | `CacheModule` removed. |
| `apps/api/src/config/env.ts` | `REDIS_URL` removed. |
| `apps/api/package.json` + lockfile | `redis` dependency removed. |
| `infra/docker-compose.yml`, `.github/workflows/ci.yml`, `.env.example` | Redis service, env var and CI job removed. |

## 6. Behaviour change

| Before | After |
|---|---|
| Sliding window: a hit expires exactly `window` seconds after it was recorded. | Fixed window: counters reset at each epoch-aligned boundary. |
| Same numeric limits in `AuthService` (1/60 s cooldown, 5/h email, 20/h IP, 10/10 min verify email, 30/10 min verify IP, 10/h sessions). | **Unchanged.** |
| Fail closed when Redis cannot answer. | Fail closed when Postgres cannot answer. |
| Repeated search served from Redis in ~3 ms. | Every search fans out to the adapters; DB-first search (`docs/plans/search-catalog.md`) is the eventual fix. |

A client can get up to two allowed requests close together across a window boundary. This is the
accepted trade-off of a fixed window and matches the documented limits.

## 7. Rollback

- The public interfaces stay the same, so reintroducing Redis is an implementation swap:
  `REDIS_URL` returns, `RateLimitService` gets a Redis-backed implementation, and a cache service
  can be added in front of `SearchService`.
- Data is disposable: `rate_limits` rows can be dropped with no migration of user data.
- Keep the new ADR; reverse it with a newer ADR if Redis comes back.

## 8. When to reintroduce Redis

| Trigger | Why Redis helps |
|---|---|
| More than one API instance needs shared counters/locks | Postgres works, but a single-row-hot-key workload moves to a purpose-built store. |
| Rate-limit writes show up in Postgres load | Row churn on `rate_limits` competes with user queries. |
| Search latency needs a hot response cache again | Before DB-first search ships, a cache cuts repeat fan-outs. |
| Cross-process short-lived locks become common | `SET NX`/expiry is cheaper than advisory locks per request. |

Until one of these is measured, Postgres-only is the simpler correct system.

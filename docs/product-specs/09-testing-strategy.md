# 09 — Testing Strategy

Test pyramid plus the gates that block a merge or release.

## Layers

```mermaid
flowchart TB
  E2E[E2E · Playwright · few, critical journeys]
  CONTRACT[Contract · OpenAPI + SQL schema]
  INT[Integration · NestJS + Postgres]
  UNIT[Unit · pure functions, adapters, validation]
  E2E --> CONTRACT --> INT --> UNIT
```

| Layer | Tool | Scope | Runtime target |
|---|---|---|---|
| Unit | Vitest | Zod schemas, ranking, normalisation, import parsers, date/progress helpers | < 30 s |
| Integration | Vitest + Testcontainers (or docker compose) | Routes, repositories, sessions, rate limits, migrations | < 5 min |
| Contract | Schemathesis or Dredd-style checks | Implemented routes vs `openapi.yaml` | < 2 min |
| Schema | `db/schema.sql` applied to a fresh DB + constraint tests | DDL, indexes, CHECKs | < 1 min |
| E2E | Playwright | Guest search → sign in (stubbed email) → add → edit → delete | < 10 min |
| Visual | Playwright screenshots or Storybook snapshots | Key screens, mobile + desktop | < 5 min |
| Load | k6 | Search + entries read/write at peak | Manual / nightly |
| Accessibility | axe-core in component tests + Playwright | WCAG 2.2 AA on main screens | < 3 min |

## What must be unit tested

- Every Zod schema: valid, invalid, boundary, unknown field.
- Email normalisation and code hashing helpers.
- Ranking: exact > prefix > fuzzy > popularity; stable tiebreak.
- Adapter normalisers with golden JSON fixtures (no network).
- Import parsers for MAL XML, Goodreads CSV, Letterboxd CSV.
- Status/progress derivations (e.g. completed implies progress = total when known).
- Cursor encode/decode round-trip.

## What must be integration tested

- `POST /auth/email/request` → row created, email sender called (fake), generic 202.
- `POST /auth/email/verify` → happy path, wrong code, expired, consumed, attempts exhausted.
- Session cookie set/cleared; protected route rejects missing/expired sessions.
- `GET /search` persists candidates: repeated queries leave one row per `(source, externalId)`,
  facets are replaced, and a database write failure still returns live results.
- `POST /entries` with `titleId` and with inline `title`; idempotent retry.
- `PATCH /entries/{id}` partial updates; validation failures.
- `DELETE /entries/{id}` idempotent.
- `GET /entries` cursor pagination stability under concurrent inserts.
- Rate limits trip at the documented thresholds; fixed-window counters live in `rate_limits`, and a
  database failure returns 503 `dependency_down`.
- `GET /search` with one source failing returns partial; all failing returns 503.
- Import job lifecycle with a small fixture file.
- Migration up from empty DB; seed script idempotent.

## What must be E2E tested

1. Guest searches, sees results from ≥ 2 sources, opens a detail page.
2. Guest clicks Add, signs in via a stubbed code, entry is created, editor opens.
3. Signed-in user edits status/progress/rating and sees the list update.
4. User deletes an entry and it disappears from the list.
5. User imports a small MAL fixture and sees the summary.
6. User opens Wrapped and sees panels.
7. Keyboard-only: full add-to-list journey with no mouse.
8. Mobile viewport (375×812): search and list usable.

Email is stubbed in E2E via a test inbox endpoint or a captured outbox; never send real mail in CI.

## Fixtures and data

- Golden adapter fixtures live in `apps/api/src/adapters/fixtures/`.
- Import fixtures are trimmed real exports (no personal data) in `apps/worker/fixtures/`.
- Seed data for local dev: 20 titles across all five kinds, 3 users, mixed statuses.
- Never use production data in tests. Anonymise any staging copy.

## Contract and schema gates

- CI validates `openapi.yaml` (lint + parse).
- Every route has a test asserting the documented status codes and response shape.
- `db/schema.sql` is applied in CI; a drift check fails if the ORM schema and SQL disagree.
- The OpenAPI and SQL files are reviewed in the same PR as the code that changes them.

## Load testing

Scenarios (k6):

| Scenario | Shape | Pass criteria |
|---|---|---|
| Search burst | 50 RPS for 5 min (live adapters) | p95 ≤ 2 s, error < 1% |
| List read | 100 RPS for 5 min | p95 ≤ 400 ms |
| Write burst | 20 RPS creates/updates | p95 ≤ 600 ms, zero duplicates |
| Auth burst | 10 RPS request+verify | No lockouts, rate limits correct |

Run before launch and after any query or index change.

## CI gates (merge blockers)

1. Typecheck passes (strict).
2. Lint passes with no warnings in changed files.
3. Unit + integration tests pass.
4. Contract and schema checks pass.
5. Bundle size within budget.
6. axe scan: zero serious/critical on changed screens.
7. No new high/critical dependency advisories.

## Release gates (promotion blockers)

1. Full E2E green on staging.
2. Load test meets targets on staging.
3. Backup restore rehearsed in the last quarter.
4. Privacy policy and terms live.
5. Email deliverability verified (SPF/DKIM/DMARC pass).
6. Rollback rehearsed.

## Coverage expectations

- No global percentage target; instead:
- 100% of Zod schemas and import parsers covered.
- 100% of auth branches covered.
- Every endpoint has at least one happy-path and one failure test.
- Every documented failure mode in `03-api-contract.md` has a test.

## Test data hygiene

- Tests create and roll back their own data.
- Integration tests run against an ephemeral database per run.
- No test depends on execution order.
- Time-dependent tests inject a clock; never sleep.

## Manual test checklist (pre-release)

- [ ] Sign in on a clean browser; cookie is `HttpOnly` and `Secure`.
- [ ] Sign out; protected page redirects.
- [ ] Add, edit, delete an entry.
- [ ] Search with one source artificially failing shows the partial banner.
- [ ] Import a MAL export end to end.
- [ ] Wrapped renders and the share image downloads.
- [ ] Export data produces a valid JSON file.
- [ ] Delete account removes the user and entries.
- [ ] Keyboard-only pass on search, sign-in, list.
- [ ] Screen reader pass on sign-in and entry editor.
- [ ] Mobile pass on iOS Safari and Android Chrome.

# 12 — Release and Cutover

How the project moves from docs to a live, multi-user product without breaking the existing static
site or losing the personal list.

## Milestones

```mermaid
flowchart LR
  M0[M0 · Docs frozen] --> M1[M1 · Skeleton]
  M1 --> M2[M2 · Catalog + search]
  M2 --> M3[M3 · Auth]
  M3 --> M4[M4 · Entries + list]
  M4 --> M5[M5 · Seed + import]
  M5 --> M6[M6 · Wrapped]
  M6 --> M7[M7 · Hardening]
  M7 --> M8[M8 · Launch]
```

| Milestone | Exit criteria |
|---|---|
| M0 Docs frozen | This spec pack reviewed; P0 ADRs accepted |
| M1 Skeleton | Monorepo builds; CI green; health endpoint; DB migrates |
| M2 Catalog + search | Adapters + `/search` + `/titles/{id}`; partial-result handling |
| M3 Auth | Request/verify/logout/me; cookie sessions; rate limits; tests |
| M4 Entries + list | CRUD, list UI, guest gate, entry editor |
| M5 Seed + import | Existing list seeded; MAL import end to end |
| M6 Wrapped | Aggregation + panels + share image |
| M7 Hardening | NFR budgets met; a11y pass; load test; backups drilled |
| M8 Launch | Launch checklist complete; rollback rehearsed |

**Status (2026-11-29):** M0 frozen. M1 complete. **M2 complete and verified locally:** the three
source adapters (TMDB, AniList, Open Library), `GET /api/search` with fan-out, dedupe, filtering,
ranking and partial results (no response cache; Redis deferred, ADR-029), plus
`GET /api/titles/{id}`. Search was checked against the live sources; every search fans out until
DB-first search lands. TMDB reports `disabled` until `TMDB_API_KEY` is set.

**M3 complete and verified locally:** request/verify/logout/me, HMAC-hashed six-digit codes with a
10-minute lifetime and 5 attempts, HttpOnly cookie sessions with a 30-day sliding expiry, Postgres
fixed-window rate limits that fail closed, Origin checks on writes, and a console email transport
until OD-1 is decided. Verified against the real database: request → verify → `/me` →
logout, cooldown 429 with `Retry-After`, and a 403 on an origin mismatch. The CI workflow is
committed but has not run on a remote yet.

M1 evidence: the monorepo builds, typechecks and tests, the schema migrates twice cleanly, the
source seed is idempotent, and `GET /api/health` returns `ok` with `database: ok`.

## Environments and promotion

| Stage | Gate |
|---|---|
| Local | Unit + integration green |
| Preview (per PR) | Build + Playwright smoke |
| Staging | Full E2E, load test, migrations applied |
| Production | Manual approval, green staging, checklist |

Promotion is artifact-based: the exact build tested on staging is the build deployed.

## Cutover from the original site

The original static site and its Python pipeline have been removed from the working tree; they are
preserved in git history and the `v1-original` tag, which remains the reference for the owner's
data. The new app no longer reads `site/data/`, `cache/` or a committed MAL export.

Rules:

- The original state is tagged (`v1-original`) — done.
- Seed the owner's list from an uploaded export; it is the reference dataset.
- There is no parallel-run requirement: the static app is not part of this repository.

## Launch checklist

### Blocking

- [ ] Privacy policy and terms published.
- [ ] Account export and deletion title.
- [ ] Email deliverability: SPF, DKIM, DMARC pass; sending domain warmed.
- [ ] Backups configured and a restore actually performed.
- [ ] Rollback rehearsed (deploy previous build; migrations are compatible).
- [ ] Rate limits verified in production config.
- [ ] Security headers verified (CSP, HSTS, etc.).
- [ ] No high/critical dependency advisories.
- [ ] Load test meets targets on staging.
- [ ] Attribution for TMDB, AniList, Open Library visible.
- [ ] Error reporting and alerts wired.

### Non-blocking but expected

- [ ] Status page or at least a status note.
- [ ] On-call/contact path documented.
- [ ] Cost alarms at the planning ceiling.
- [ ] Analytics dashboards for the two funnels.

## Rollback plan

| Failure | Action |
|---|---|
| Bad web deploy | Redeploy previous static build (CDN cache purge) |
| Bad API deploy | Redeploy previous container; migrations must be backward compatible |
| Bad migration | Forward fix preferred; if destructive, restore from backup per RPO |
| Email provider outage | Show "sign-in is temporarily unavailable"; do not allow passwordless bypass |
| Source outage | Partial search already degrades; show source status |
| Postgres outage | Search still answers from live adapters; auth writes and list reads return 503 |

Migrations must be backward compatible for one release so a rollback does not need a down-migration.

## Post-launch

- **Day 1:** watch 5xx, auth success rate, search partial rate, email bounce rate.
- **Week 1:** review funnels, error budget burn, cost.
- **Month 1:** decide on import expansion, Wrapped cadence, and whether to merge cross-source
  duplicates.
- **Quarterly:** restore drill, dependency audit, NFR budget review.

## Versioning

- Web and API share a version string in `package.json`.
- Breaking API changes require `/api/v2`.
- Migrations carry sequential numeric prefixes.
- Changelog entries are user-facing and grouped by added/changed/fixed.

## Communication

- Pre-launch: a short note to the original author crediting the fork and permission.
- Launch: a changelog post describing accounts, search across media, and import.
- Incidents: a plain-language note after resolution; no blame, what happened and what changed.

## Definition of launched

1. A new user can sign in, search, add, edit and see their list.
2. The owner's existing list is present and correct.
3. Search returns results from at least two sources under normal conditions.
4. Backups and rollback are proven, not assumed.
5. Privacy, terms and data export/delete exist.

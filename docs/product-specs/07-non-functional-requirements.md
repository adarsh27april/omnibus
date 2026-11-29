# 07 — Non-Functional Requirements

Budgets the product must meet. These are targets, not aspirations; a release that misses a P0
budget does not ship.

## Performance budgets

| Surface | Metric | Target | Hard limit |
|---|---|---|---|
| Web bundle (initial JS, gzip) | Size | ≤ 180 KB | 250 KB |
| Web bundle (total JS, gzip) | Size | ≤ 300 KB | 400 KB |
| First contentful paint (4G, mid phone) | Time | ≤ 1.5 s | 2.5 s |
| Largest contentful paint | Time | ≤ 2.5 s | 4 s |
| Interaction to next paint | Time | ≤ 200 ms | 500 ms |
| `GET /search` (cache hit) | p95 | ≤ 100 ms | 300 ms |
| `GET /search` (cache miss, 3 sources) | p95 | ≤ 1.2 s | 2 s |
| `GET /entries` | p95 | ≤ 150 ms | 400 ms |
| `POST /entries` | p95 | ≤ 200 ms | 600 ms |
| `POST /auth/email/request` | p95 | ≤ 400 ms (excluding provider) | 1 s |
| `POST /auth/email/verify` | p95 | ≤ 250 ms | 800 ms |
| `GET /wrapped` (cached) | p95 | ≤ 200 ms | 600 ms |

Rules:

- Measure at p95, not average.
- Search has a hard server budget of 3 s; it returns partial results rather than waiting.
- No endpoint may hold a database transaction open across a network call.

## Availability and reliability

| Item | Target |
|---|---|
| API monthly availability | 99.5% |
| Search degradation | Returns partial results, never a blank page |
| Auth availability | 99.5%; email provider outage is a documented degraded state |
| Error budget | 0.5% of monthly requests |
| Planned maintenance | Announced; auth still readable if possible |

Failure policy:

- Read paths degrade: cached data or partial results before errors.
- Write paths fail closed and clearly: a write either succeeds or returns a typed error.
- Auth rate limiting fails closed if Redis is down (503), never open.

## Scalability assumptions

| Dimension | v1 planning number | First revisit |
|---|---|---|
| MAU | 1,000 | 10,000 |
| Works stored | 100,000 | 1,000,000 |
| Entries stored | 500,000 | 5,000,000 |
| Peak API RPS | 50 | 500 |
| Concurrent imports | 5 | 50 |
| Postgres size | < 5 GB | 50 GB |

Design must allow horizontal API scaling (stateless) and separate worker scaling.

## Security requirements

| Area | Requirement |
|---|---|
| Transport | TLS 1.2+, HSTS, no mixed content |
| Sessions | `HttpOnly` + `Secure` + `SameSite=Lax` cookie, hashed tokens at rest |
| Secrets | Environment only; never in the bundle, repo or logs |
| Input | Zod validation on every request; unknown fields rejected |
| SQL | Parameterised queries only; no string interpolation |
| Headers | CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'` |
| Dependencies | No known critical/high advisories at release; automated audit in CI |
| Rate limits | At the edge and in the API |
| PII in logs | No emails, codes, tokens or notes |
| Admin | No admin surface in v1; operator tasks via CLI with audited access |

## Privacy and data protection

| Requirement | Detail |
|---|---|
| Data collected | Email, display name (optional), list data, session metadata (UA, IP) |
| Purpose | Authentication and the user's own tracker |
| Third parties | TMDB, AniList, Open Library (search); email provider (auth) |
| Data sent to sources | Search queries only; never user identity or list contents |
| Account export | Full JSON export of profile + entries on request |
| Account deletion | Hard delete within 30 days; sessions and imports cascade |
| Cookies | One first-party session cookie; no analytics cookies in v1 |
| Retention | Codes 24 h, sessions to expiry, imports 90 days, logs 30 days |

A privacy policy and terms page are launch blockers, not nice-to-haves.

## Accessibility

Target: WCAG 2.2 AA.

- Keyboard reachable for every action; visible focus.
- Semantic landmarks and headings; one `h1` per page.
- Colour contrast ≥ 4.5:1 for text, ≥ 3:1 for UI boundaries.
- `prefers-reduced-motion` respected for transitions.
- Form errors announced via `aria-live` and tied to inputs with `aria-describedby`.
- Images have alt text; decorative images are `alt=""`.
- Status is never conveyed by colour alone (pair with icon or text).
- Touch targets ≥ 44×44 px.

## Internationalisation

- v1 is English only, but no hardcoded user-facing strings in components; a single message catalog.
- Store titles as returned by sources; never transliterate.
- Dates rendered in the user's locale; stored as UTC.
- Layout must tolerate 30% text expansion.

## Browser and device support

| Tier | Support |
|---|---|
| Evergreen desktop (Chrome, Firefox, Safari, Edge) | Full |
| iOS Safari, Android Chrome (last 2 versions) | Full |
| Older browsers | Read-only, no guarantee |
| JavaScript disabled | Static message only |

Mobile-first layout: design at 360 px wide first, then scale up.

## Observability requirements

- Structured JSON logs with request id; no PII.
- Metrics: request rate, error rate, latency percentiles, DB pool, cache hit rate, email failures,
  adapter error rate, import throughput.
- Traces across HTTP → service → adapter → DB.
- Alerts: 5xx > 1% for 5 min, p95 latency breach for 10 min, auth failure spike, email bounce rate,
  backup failure, certificate expiry < 14 days.

## Cost ceiling (planning)

| Item | Monthly ceiling |
|---|---|
| API + worker compute | $40 |
| Postgres | $30 |
| Redis | $15 |
| Object storage + egress | $10 |
| Email (transactional) | $10 |
| Error/trace tooling | $0–25 |

If a design choice breaks this ceiling at 1,000 MAU, it needs an explicit decision-log entry.

## Definition of done for NFRs

A feature is not done until:

1. It meets its latency budget on the reference dataset.
2. It has no new critical/high security advisories.
3. It is keyboard-usable and passes an axe scan with zero serious issues.
4. It logs and meters the failures it can produce.
5. Its cost impact is understood.

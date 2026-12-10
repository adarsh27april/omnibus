# 03 — API Contract

Machine-readable source of truth: [`openapi.yaml`](./openapi.yaml). This document records the
conventions the schema cannot express well.

## Base URL and shape

- Base path: `/api` on the same origin as the web app.
- Content type: `application/json` for requests and responses.
- Errors: `application/problem+json` (RFC 9457).
- IDs are strings in JSON, even when the database uses bigint.
- Dates: `date` for calendar dates (`YYYY-MM-DD`), `date-time` for instants (ISO 8601 UTC).
- Field naming: `camelCase` in JSON, `snake_case` in SQL. The repository maps between them.

## Authentication

- A single `sid` cookie, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, 30-day sliding expiry.
- Public endpoints: `/auth/email/request`, `/auth/email/verify`, `/search` (catalog reads;
  `?mode=live` needs a session), `/titles/{id}`, `/filters`, `/health`.
- Everything else requires a valid session.
- The server never trusts a user id from the client. Identity is resolved from the session on every
  request.
- CSRF: `SameSite=Lax` plus an `Origin` check on all non-GET requests.

## Error model

```json
{
  "type": "https://omnibus.app/problems/code-expired",
  "title": "Sign-in code expired",
  "status": 401,
  "detail": "Request a new code and try again.",
  "instance": "/api/auth/email/verify",
  "code": "code_expired"
}
```

| HTTP | `code` examples | Meaning |
|---|---|---|
| 400 | `invalid_request`, `validation_failed` | Malformed body or query |
| 401 | `unauthorized`, `code_invalid`, `code_expired`, `session_expired` | Not authenticated or code rejected |
| 403 | `forbidden` | Authenticated but not allowed |
| 404 | `not_found` | Missing title, entry or import |
| 409 | `conflict`, `already_exists` | Duplicate or incompatible state |
| 422 | `validation_failed` | Semantic validation failure |
| 429 | `rate_limited` | Too many requests; see `Retry-After` |
| 500 | `internal_error` | Unexpected failure; never leaks internals |
| 503 | `source_unavailable`, `catalog_unavailable`, `dependency_down` | Upstream or dependency failure |

Rules:

- Never return a raw database error, stack trace or upstream payload.
- Validation errors include `errors[]` with `path` and `message`.
- Auth errors never reveal whether an email is registered.

## Pagination

Two deliberate modes:

| Endpoint | Mode | Parameters |
|---|---|---|
| `GET /search` | Page-based | `page`, `limit` (1–50, default 20) |
| `GET /entries` | Cursor-based | `cursor`, `limit` (1–50, default 20) |
| `GET /imports` | Simple list | none in v1 |

Entry cursors are opaque, stable for a given sort, and encode the last row's sort key + id. They
must not be constructed by clients.

## Idempotency

- `POST /entries` is safe to retry. The server upserts the title by `(source, externalId)` and the
  entry by `(userId, titleId)`.
- `POST /auth/email/request` is safe to retry but rate limited; a new request invalidates the old
  code.
- `POST /imports` creates a job from a JSON body (`{ source, username? }`); repeating creates a new
  job. Multipart file uploads are specified but not implemented yet (see the codebase map's gaps).
- `DELETE` is owner-scoped: deleting an unknown or already-deleted entry returns `404 not_found`;
  repeating the call never changes state.

## Rate limits

| Scope | Limit (proposal) | Key |
|---|---|---|
| Email code request | 5 per hour, 1 per 60 seconds | email + IP |
| Email code verify | 10 per 10 minutes | email + IP |
| Search (catalog) | 60 per minute | IP (anonymous) or user |
| Live search | 10 per hour | user |
| Writes | 120 per minute | user |
| Imports | 3 per day | user |

Headers on 429: `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
`X-RateLimit-Reset`.

## Validation

All input is validated with Zod schemas in `apps/api/src/shared`. Rules that matter:

- `email`: valid format, max 320 chars, lowercased before storage.
- `code`: exactly six digits.
- `status`: one of the six vocabulary values.
- `rating`: integer 1–10 or null.
- `progress`: integer ≥ 0.
- `notes`: max 2,000 chars.
- `q`: 1–100 chars after trimming.
- Unknown fields are rejected, not ignored.

## Endpoint summary

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/email/request` | public | Send a code |
| POST | `/auth/email/verify` | public | Verify code, set session |
| POST | `/auth/logout` | session | Destroy session |
| GET | `/auth/me` | session | Current user |
| GET | `/search` | public catalog / session live | Catalog search (public); `?mode=live` fetches providers (session, 10/hour) |
| GET | `/titles/{id}` | public | Title detail |
| GET | `/entries` | session | List entries |
| POST | `/entries` | session | Add entry |
| GET | `/entries/{id}` | session | Entry detail |
| PATCH | `/entries/{id}` | session | Update entry |
| DELETE | `/entries/{id}` | session | Delete entry |
| GET | `/wrapped` | session | Wrapped data |
| GET | `/stats` | session | Summary stats |
| GET | `/filters` | public | Facet values |
| GET | `/imports` | session | List imports |
| POST | `/imports` | session | Start import |
| GET | `/imports/{id}` | session | Import status + rows |
| GET | `/health` | public | Health check |

## Examples

### Request a code

```http
POST /api/auth/email/request
Content-Type: application/json

{ "email": "person@example.com" }
```

```http
HTTP/1.1 202 Accepted
Content-Type: application/json

{ "message": "If that email can sign in, a code is on its way.", "retryAfterSeconds": 60 }
```

### Verify and set the cookie

```http
POST /api/auth/email/verify
Content-Type: application/json

{ "email": "person@example.com", "code": "481920" }
```

```http
HTTP/1.1 200 OK
Set-Cookie: sid=...; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000
Content-Type: application/json

{ "user": { "id": "...", "email": "person@example.com", "createdAt": "..." }, "isNewUser": true }
```

### Add an entry from a search candidate

```http
POST /api/entries
Content-Type: application/json
Cookie: sid=...

{
  "title": {
    "source": "tmdb",
    "externalId": "1396",
    "kind": "series",
    "title": "Breaking Bad",
    "year": 2008
  },
  "status": "watching",
  "progress": 3
}
```

### Validation error

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json

{
  "type": "https://omnibus.app/problems/validation-failed",
  "title": "Validation failed",
  "status": 400,
  "code": "validation_failed",
  "errors": [
    { "path": "rating", "message": "Expected an integer between 1 and 10" }
  ]
}
```

## Versioning

- v1 lives at `/api` with no version segment.
- Breaking changes require `/api/v2` or an explicit media type version.
- Additive changes (new optional fields, new endpoints) are allowed within v1.
- Deprecations are announced in the OpenAPI description and logged for 90 days.

## Contract tests

- CI validates `openapi.yaml` with a linter.
- Every implemented route is checked against the spec (response shape, status codes).
- A request/response example per endpoint is kept in the spec or generated from tests.
- Drift between code and spec is a release blocker.

## Open questions

- Do we need `ETag` / `If-None-Match` for entry lists in v1?
- Should `POST /entries` return 200 or 201 when the entry already exists? The spec currently
  returns 200 for an existing entry and 201 for a new one.
- Do we expose a public read-only list URL in v1? Not currently.

# 04 — Backend and Auth

## The idea

A small, boring backend that does four things well: accounts, search, entries, and serving title
details. Everything else (caching, ranking) is an implementation detail behind those four.

## Technology

Node.js with NestJS on the Fastify adapter, in TypeScript. It keeps one language across the whole stack, is quick to build, and has a
mature ecosystem for routing, validation and auth. Postgres for storage. Keys and secrets live in
environment variables on the server, never in the repo or the browser.

## The API surface (in plain language)

- Auth: request an email code, verify it, log out, and a "who am I" call.
- Search: given a query and optional filters (kinds, countries, genres), return candidates from all
  sources.
- Entries: list my entries, add an entry from a candidate, update status, progress, rating and
  notes, and delete an entry.
- Titles: fetch the full detail of one title, and optionally refresh its metadata from the source.

## Auth approach for v1

Passwordless email. The user enters their email, receives a six-digit code, and enters it. There is
no password and no social login in v1. Receiving the code proves ownership of the address, so email
verification is automatic.

- Codes are six digits, hashed at rest, single use, expire in ten minutes and allow five attempts.
- Request and verify are rate limited per email and per IP, with a resend cooldown.
- A successful verify finds or creates the user, then creates a server-side session delivered as an
  httpOnly, Secure, SameSite=Lax cookie.
- Because there is no password, there is no password reset; recovery is the same code flow.
- Email delivery is now a real dependency: use a transactional provider and set up SPF, DKIM and
  DMARC. Without deliverability, nobody can sign in.

Auth stays a small, replaceable module, so adding Google or passkeys later does not touch search or
entries.

## Guest access (read-only)

Search and title detail are public endpoints, so a visitor can browse without an account. Every
write requires a session: the add action prompts sign-in first, then posts the entry and saves it
directly to Postgres. There is no browser-side draft to merge, so no import-draft endpoint and no
reconciliation step.

## Errors, limits and safety

- Per-user rate limits on search and writes.
- Friendly, specific error messages for rate-limited or missing sources.
- Validate and cap entry fields (rating range, progress not negative, notes length).
- Never trust the client for identity; derive the user from the session on every write.
- Cap code requests and verification attempts; add a resend cooldown.
- Do not reveal whether an email is registered.

## Execution plan hooks

- Scaffold the Node.js API and database connection.
- Implement passwordless email auth: request code, verify code, session, logout.
- Add a transactional email provider and the verification email template.
- Implement search, entries CRUD and title detail endpoints.
- Add validation, rate limiting and a health check.
- Wire the read-only public endpoints and the auth gate on writes.

## Definition of done

A user can enter their email, receive a code, sign in, search, add an entry, change its status and
progress, and see their list, entirely through the API.

## Open questions

- Six-digit code or magic link for v1? (Code is recommended: it works in the same tab and survives
  email link scanners.)
- Which transactional email provider: Resend, Postmark or SES?
- Do we allow one account to have multiple profiles (for couples or families) now or later?

# 04 — Auth Spec (Passwordless Email)

Decision: passwordless email only in v1. No password, no Google, no phone. Email is both the
identifier and the credential.

## Goals

- Sign in with an email address and a six-digit code.
- No password storage, no password reset, no social provider.
- One flow for sign-up and sign-in: first successful verification creates the account.
- Sessions survive 30 days on the same browser.
- Abuse-resistant: no inbox spam, no account enumeration, no code brute force.

## Non-goals for v1

- Google / Apple / GitHub OAuth.
- Magic links (the code is the v1 mechanism).
- Passkeys, 2FA, backup email.
- Organisation SSO.

## Identity model

- `users.email` is the identity, normalised to lowercase.
- `users.email_verified_at` is set on the first successful verification.
- A user row is created at verification time, not at code request time.
- Deleting an account hard-deletes the user and cascades sessions, entries and imports.

## Flow: request a code

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant D as Postgres
  participant M as Email provider

  U->>W: enter email
  W->>A: POST /auth/email/request
  A->>D: read auth_lockouts and codes sent in the last hour/day
  alt address is locked
    A-->>W: 429 sign_in_locked + Retry-After
  else resend ladder or cap reached
    A-->>W: 429 rate_limited + Retry-After
  else allowed
    A->>A: generate 6-digit code, HMAC with CODE_SECRET
    A->>M: send code email
    A->>D: invalidate older codes, insert email_codes (email, hash, expiry)
    A-->>W: 202 generic message
  end
```

## Flow: verify a code

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant D as Postgres

  U->>W: enter code
  W->>A: POST /auth/email/verify
  A->>D: update fixed-window rate limits (IP)
  A->>D: read auth_lockouts
  alt address is locked
    A-->>W: 429 sign_in_locked + Retry-After
  else continue
    A->>D: load newest active code for email
    alt missing or expired or consumed
      A-->>W: 401 code_expired
    else attempts >= 5
      A->>D: write a two-hour lockout
      A-->>W: 429 sign_in_locked
    else hash mismatch
      A->>D: attempts += 1
      A-->>W: 401 code_invalid
      Note over A,D: the fifth mismatch burns the code and writes the lockout
    else match
      A->>D: mark consumed
      A->>D: find or create user
      A->>D: create session (token hash)
      A-->>W: 200 + Set-Cookie sid
    end
  end
```

## Code rules

| Rule | Value |
|---|---|
| Length | 6 digits |
| Alphabet | `0-9`, leading zeros allowed |
| Lifetime | 10 minutes |
| Attempts | 5 per code, then invalidated and the address is locked for 2 hours |
| Reuse | Single use; consumed on success |
| Storage | HMAC-SHA256(code, `CODE_SECRET`) |
| Request behaviour | Invalidates any active code for the same email |
| Delivery | Transactional email, plain text + HTML |
| Resend cooldown | Ladder: 60 s, 2 min, 5 min, 15 min, 1 hour |

Do not use `Math.random()`. Use `crypto.randomInt(0, 1_000_000)` and zero-pad.

Local development uses a console transport that logs the code to the API process output. Real
delivery uses Resend (`EMAIL_PROVIDER=resend`) behind the same `EmailService` interface (ADR-036);
a failed send returns 503 and never leaves a stored code that nobody received.

## Rate limits

| Action | Limit | Key | Response |
|---|---|---|---|
| Request | 60 s → 2 min → 5 min → 15 min → 1 hour, by codes sent this hour | email | 429 + `Retry-After` |
| Request | 5 per hour | email | 429 |
| Request | 10 per day | email | 429 |
| Request | 20 per hour | IP | 429 |
| Verify | 5 wrong codes per code | email | 429 `sign_in_locked` for 2 hours |
| Verify | 30 per 10 min | IP | 429 |
| New sessions | 10 per hour | user | 429 |

The resend ladder, hourly cap and daily cap are derived from `email_codes` rows, not counters, so
they survive restarts and are exact. A live lockout in `auth_lockouts` refuses both requesting and
verifying: the response is `429 sign_in_locked` with `Retry-After` and a message naming the wait.

IP-level limits live in Postgres as fixed-window counters (`rate_limits`, keyed by `key` and the
epoch-aligned `window_start`). If the database is unavailable, auth writes fail closed (return 503),
never open. See ADR-029 and `docs/plans/drop-redis.md`.

## Session rules

| Rule | Value |
|---|---|
| Token | 32 random bytes, base64url |
| Storage | HMAC-SHA256(token, `SESSION_SECRET`) in `sessions.token_hash` |
| Cookie name | `sid` |
| Flags | `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` |
| Lifetime | 30 days, sliding on use |
| Rotation | New token on login; old session kept until logout or expiry |
| Logout | Delete the session row, clear the cookie |
| Device list | Show `user_agent`, `ip`, `last_used_at`; allow revoke |
| Cleanup | Delete expired rows daily |

Sliding expiry updates `last_used_at` at most once per hour per session to avoid write amplification.

## Cookie and CSRF

- Same-origin deployment keeps the cookie first-party.
- `SameSite=Lax` blocks cross-site POSTs.
- Additionally check `Origin` / `Referer` on non-GET requests and reject mismatches.
- No token is ever exposed to JavaScript.

## Email content

Subject: `Your Omnibus sign-in code`

Body outline:

- The six-digit code, large and copyable.
- "This code expires in 10 minutes."
- "If you didn't request it, ignore this email."
- No marketing, no tracking pixels, no links that auto-sign-in.
- Plain-text alternative required.

From address: a verified subdomain such as `login@omnibus.app`. Set SPF, DKIM and DMARC before
launch.

## Abuse cases

| Attack | Mitigation |
|---|---|
| Inbox spam via repeated requests | Per-email ladder (60 s → 1 h) and daily cap, per-IP limits |
| Code brute force | 6 digits, 5 attempts, 10-minute lifetime, 2-hour lockout after the fifth |
| Account enumeration | Generic 202 response; identical timing where practical |
| Session theft via XSS | `HttpOnly` cookie, CSP, no tokens in JS |
| CSRF | `SameSite=Lax` + Origin check |
| Credential stuffing | Not applicable (no passwords); rate limits still apply |
| Email bombing a victim | Per-email hourly and daily caps + per-IP cap |
| Replay of consumed code | `consumed_at` check; single use |
| Locking a user out on purpose | Accepted trade-off: a known address can be locked for two hours (ADR-035) |

## Edge cases

- **Unknown email:** create the user after successful verification.
- **Existing user:** sign in, update `last_used_at`, keep `email_verified_at`.
- **Expired code:** return `code_expired`, offer resend.
- **Too many attempts:** the fifth wrong code burns the code and writes a two-hour lockout; both
  requesting and verifying return `429 sign_in_locked` with the wait.
- **Locked address:** no new code is sent and no guess is checked until `locked_until` passes. Two
  hours is the ceiling; the row is deleted as soon as it expires.
- **Two tabs:** the newest code wins; older codes are invalidated on request.
- **Email changed later:** not in v1; would require a verification flow for the new address.
- **Lost email access:** account is unrecoverable in v1. Document this clearly; add backup email or
  passkeys later.

## Data retention

| Data | Retention |
|---|---|
| Active codes | Until expiry or consumption |
| Consumed/expired codes | 24 hours, then deleted |
| Lockouts | Deleted as soon as `locked_until` passes |
| Sessions | Until expiry, then deleted |
| Auth logs | 30 days, no code values, no full email in logs |

## Test cases

1. Request a code for a new email → 202, row created, email sent.
2. Request again within 60s → 429 with `Retry-After`.
3. Request a second code after the wait → old code invalid, new code valid, next wait doubles.
4. Verify with the correct code → 200, user created, cookie set, `email_verified_at` set.
5. Verify with a wrong code 5 times → code burned, `429 sign_in_locked` for two hours; the right
   code and a fresh request are refused until it expires.
6. Verify an expired code → 401 `code_expired`.
7. Verify a consumed code → 401.
8. Verify with an existing user → no duplicate user, session created.
9. Logout → session row deleted, cookie cleared, protected endpoint returns 401.
10. Expired session → 401, cookie cleared.
11. Origin mismatch on POST → 403.
12. Rate limit uses Postgres; database down → auth writes return 503 `dependency_down`.
13. The eleventh code in a day is refused; a rejected provider send returns 503 without storing a code.

## Open questions

- Code vs magic link: the spec uses a code. A link would need a separate token table and redirect
  handling.
- Backup email for recovery: post-v1.
- Session lifetime: 30 days proposed; 7 days is stricter.

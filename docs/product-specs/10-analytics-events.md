# 10 — Analytics Events

Minimal, privacy-respecting event taxonomy. No third-party ad trackers; no cookies beyond the
session. Events are first-party, server-authoritative where possible, and contain no PII.

## Principles

- Event names are `object_action`, past tense (`entry_created`).
- Server-side events are the source of truth for funnels; client events add UI context.
- Never send email, notes, free-text queries longer than 100 chars, or IP.
- A user id is sent only when signed in; guests use an anonymous session-scoped id.
- No event is a launch blocker; missing events block measuring a funnel, not shipping.

## Identity

| Field | Value |
|---|---|
| `user_id` | Present when signed in |
| `anon_id` | Random, session-scoped, not persisted across visits |
| `session_id` | Internal, not the auth session |
| `app_version` | Build hash |
| `platform` | `web` |

## Core events

| Event | When | Key properties |
|---|---|---|
| `page_viewed` | Route render | `route`, `referrer_kind` |
| `search_submitted` | Query sent | `query_length`, `kinds`, `has_filters` |
| `search_completed` | Response rendered | `result_count`, `partial`, `took_ms`, `source_statuses` |
| `search_failed` | All sources failed | `reason` |
| `title_viewed` | Detail page | `title_id`, `source`, `kind` |
| `add_clicked` | Add button | `title_id`, `kind`, `signed_in` |
| `signin_gate_shown` | Guest hits Add | `title_id` |
| `signin_code_requested` | Request accepted | `is_new_email_guess` (never the email) |
| `signin_completed` | Verify success | `is_new_user` |
| `signin_failed` | Verify failure | `reason` (`invalid`, `expired`, `rate_limited`) |
| `entry_created` | Entry written | `title_id`, `kind`, `status`, `from_search` |
| `entry_updated` | Patch applied | `entry_id`, `changed_fields` |
| `entry_deleted` | Delete | `entry_id` |
| `list_viewed` | My list render | `status_filter`, `count` |
| `list_filtered` | Filter change | `filters` |
| `import_started` | Job accepted | `source` |
| `import_completed` | Job done | `source`, `total`, `matched`, `unmatched`, `duration_ms` |
| `import_failed` | Job failed | `source`, `reason` |
| `wrapped_viewed` | Wrapped render | `year` |
| `wrapped_shared` | Share action | `channel` (`download`, `copy_link`) |
| `export_requested` | Data export | — |
| `account_deleted` | Deletion | — |

## Funnel definitions

### Acquisition → activation

```mermaid
flowchart LR
  A[page_viewed /] --> B[search_submitted]
  B --> C[title_viewed]
  C --> D[add_clicked guest]
  D --> E[signin_completed]
  E --> F[entry_created]
```

Activation = `entry_created` within 24 h of first `page_viewed`.

### Import funnel

```mermaid
flowchart LR
  A[import_started] --> B[import_completed]
  B --> C[list_viewed with import]
  C --> D[entry_updated]
```

## Derived metrics

| Metric | Definition |
|---|---|
| Guest → sign-in rate | `signin_completed` / `signin_gate_shown` |
| Search success rate | `search_completed` with ≥1 result / `search_submitted` |
| Partial rate | `search_completed` with `partial=true` / all completions |
| Add conversion | `entry_created` / `add_clicked` |
| Time to first entry | median(`entry_created` − first `page_viewed`) |
| Import match rate | `matched` / `total` per import |
| Retention proxy | users with ≥1 `entry_updated` in week N |

## Storage and retention

- Raw events in an append-only table or a managed product-analytics tool.
- Retention: 13 months raw, aggregates kept indefinitely.
- No cross-site tracking; no fingerprinting.
- Aggregates are what dashboards read; raw events are for debugging funnels.

## Instrumentation rules

- One helper, `track(event, props)`, typed against the event map.
- Server events fire after the transaction commits, never before.
- A failed analytics call must never fail a user request (fire and forget, with a local buffer).
- Property names are snake_case; values are primitives or short arrays.
- Adding an event requires a line in this file and a schema entry.

## Privacy checklist per event

- [ ] No email, notes, review text, or raw query over 100 chars.
- [ ] No IP, user agent, or device fingerprint.
- [ ] `title_id`/`entry_id` are internal ids, not personal data.
- [ ] Guest events carry no persistent identifier.

## Open questions

- Managed product analytics (PostHog self-hosted, Plausible) vs a table in Postgres.
- Whether to expose a public profile/share page in v1 (would change the event set).
- Cookie-consent requirement depends on jurisdiction and the final vendor choice.

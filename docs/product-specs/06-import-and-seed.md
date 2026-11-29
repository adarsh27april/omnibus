# 06 — Import and Seed

Companion to `docs/product-plan/06-seed-and-import.md`. Two jobs: seed the existing personal list,
and let new users bring a list from another service.

## Formats

| Source | Input | Notes |
|---|---|---|
| MyAnimeList | XML export | The current repo already parses this format |
| Goodreads | CSV export | `goodreads_library_export.csv` |
| Letterboxd | CSV export | `ratings.csv`, `watched.csv`, `watchlist.csv` |

v1 ships MyAnimeList first, then Goodreads, then Letterboxd.

## Field mapping

### MyAnimeList XML → work + entry

| MAL field | Target |
|---|---|
| `series_animedb_id` | `works.external_id` (source `anilist` after matching, or MAL id stored in `raw`) |
| `series_title` | `works.title` |
| `series_type` | `works.kind` (`TV` → series/anime, `Movie` → anime, `Manga` → manga) |
| `series_episodes` | `works.episodes` |
| `my_watched_episodes` | `user_entries.progress` |
| `my_score` | `user_entries.rating` (0 means unrated) |
| `my_status` | `user_entries.status` |
| `my_start_date` | `user_entries.started_at` |
| `my_finish_date` | `user_entries.finished_at` |
| `my_comments` | `user_entries.notes` |

Status mapping:

| MAL | Ours |
|---|---|
| Watching | `watching` |
| Completed | `completed` |
| On-Hold | `on_hold` |
| Dropped | `dropped` |
| Plan to Watch | `planned` |

### Goodreads CSV → work + entry

| Goodreads column | Target |
|---|---|
| `Book Id` | provenance in `import_rows.external_id` |
| `Title` | `works.title` |
| `Author` | `works.raw.author` (search hint) |
| `Original Publication Year` | `works.year` |
| `Number of Pages` | `works.total_pages` |
| `My Rating` | `user_entries.rating` |
| `Exclusive Shelf` | `user_entries.status` |
| `Date Read` | `user_entries.finished_at` |
| `My Review` | `user_entries.notes` |

Goodreads shelves: `read` → `completed`, `currently-reading` → `reading`, `to-read` → `planned`.

### Letterboxd CSV → work + entry

| Letterboxd column | Target |
|---|---|
| `Name` | `works.title` |
| `Year` | `works.year` |
| `Letterboxd URI` | provenance in `import_rows.external_id` |
| `Rating` | `user_entries.rating` (×2 to reach 1–10) |
| `Watched Date` | `user_entries.finished_at` |
| `Review` | `user_entries.notes` |

Letterboxd rows are watched films; map to `completed`.

## Matching algorithm

For each row, in order:

1. **Exact external id** — if the import provides a source id we can map directly, look up
   `(source, external_id)`.
2. **Title + year exact** — normalise title (lowercase, strip punctuation, collapse whitespace) and
   match `works.title` with `works.year`.
3. **Adapter search** — query the relevant adapters with `title` (+ year), take the top candidate
   when confidence is high.
4. **Manual review** — store the row in `import_rows` with no `matched_work_id` and let the user
   pick.

Confidence scoring:

| Signal | Weight |
|---|---|
| Exact normalised title | 0.5 |
| Year within ±1 | 0.3 |
| Same kind | 0.1 |
| Popularity/source agreement | 0.1 |

Auto-match at ≥ 0.8; suggest at 0.5–0.8; review below 0.5.

Normalisation rules: case-fold, remove accents, strip leading articles (`the`, `a`, `an`), remove
punctuation, collapse whitespace. Never fuzzy-match across kinds.

## Idempotency

- `works` upsert by `(source_id, external_id)`.
- `user_entries` upsert by `(user_id, work_id)`.
- Re-running an import updates progress/rating/notes but never duplicates rows.
- `import_rows` is an audit log; a new import creates a new job.
- If a row was manually matched, a later re-import keeps the manual match unless the user resets it.

## Job lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> running: worker picks up
  running --> completed: all rows processed
  running --> failed: unrecoverable error
  running --> running: progress updates
  failed --> running: retry
  completed --> [*]
```

- Upload/username is validated before the job is accepted.
- The job runs in the worker, not the request handler.
- Progress is written to `imports` every N rows (e.g. 50) to avoid write amplification.
- Failures are per-row where possible; the job only fails on a fatal error (unreadable file, bad
  format).

## API

See `openapi.yaml`:

- `POST /imports` — multipart with `source`, optional `file`, optional `username`.
- `GET /imports` — job history.
- `GET /imports/{id}` — status, counts and unmatched rows.

## Error report

`GET /imports/{id}` returns rows with `error` for failures:

```json
{
  "id": "…",
  "source": "mal",
  "status": "completed",
  "total": 1082,
  "matched": 1074,
  "unmatched": 8,
  "rows": [
    { "id": "1", "title": "…", "year": 2007, "status": "completed", "matchConfidence": 0.91 },
    { "id": "2", "title": "…", "year": null, "error": "no_match" }
  ]
}
```

## Seed script

The seed is a one-off operator task, not a user-facing feature:

1. Read the existing MAL export (or `cache/mal_list.json`).
2. Map rows using the same importer.
3. Upsert works and entries for the owner account.
4. Print a summary: total, matched, unmatched, skipped.
5. Be re-runnable without duplicates.

Do not hardcode the owner's user id in code; take it from an environment variable or CLI flag.

## Acceptance tests

1. A MAL export imports 1,082 rows with the expected status counts.
2. Running the same import twice does not change row counts.
3. A row with no match lands in `import_rows` with `error = no_match`.
4. Manual matching a row creates an entry and updates the row.
5. A malformed file fails the job with a clear error and no partial writes.
6. Goodreads `read` maps to `completed`; `to-read` maps to `planned`.
7. Letterboxd ratings are scaled from 5 to 10.
8. Import progress is visible while running.
9. Unmatched rows are downloadable as CSV (post-v1 nice-to-have).

## Open questions

- Do we store the MAL id as a separate `works` source, or only as import provenance?
- How much manual match-fixing ships in v1?
- Do we support Goodreads/Letterboxd in v1, or MAL only?
- Should the seed script be a CLI, a worker job, or both?

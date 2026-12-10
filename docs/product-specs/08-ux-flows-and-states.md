# 08 — UX Flows and States

Companion to `docs/product-plan/05-frontend.md`. Every screen lists its states: empty, loading,
error, partial, success. If a state is missing here, it is not designed.

## Screen map

```mermaid
flowchart LR
  HOME[/ Home /] --> SEARCH[/ Search /]
  SEARCH --> DETAIL[/ Title detail /]
  DETAIL --> SIGNIN[/ Sign in /]
  SIGNIN --> LIST[/ My list /]
  DETAIL --> LIST
  LIST --> ENTRY[/ Entry editor /]
  LIST --> WRAPPED[/ Wrapped /]
  LIST --> SETTINGS[/ Settings /]
  SETTINGS --> IMPORT[/ Import /]
```

## Global shell

Shelf layout (`apps/web`, ADR-028):

- Desktop: a persistent 244px sidebar — brand; Browse (My list, Discover, Wrapped); Views
  (Continue, Finished this year, Favourites, Recently added) with counts; a This year summary card;
  Tools (Import); Appearance; account and sign out. **Status filtering lives in the page pills, not
  the sidebar**, so the two never duplicate.
- Tablet (≤1000px): the sidebar becomes a horizontal bar with the brand and Browse links; Views and
  the This year card hide with it.
- Mobile (≤760px): a fixed bottom nav (My list, Discover, Wrapped, Appearance); Views, status,
  medium and sort live in the bottom sheet; touch targets are at least 44px.
- Content is one column; the topline carries the date, the quick shelf filter and the account menu.
- Footer: attribution (TMDB, AniList, Open Library), privacy, terms.
- A single toast region for transient feedback.
- Guests see search and detail; "Add" is the only gated action.

## Home (guest)

States:

| State | What the user sees |
|---|---|
| Default | One-line promise, large search box, three example queries |
| Loading | Skeleton of the search box only; nothing else blocks |
| Error | Inline message: "Search is unavailable right now." with a retry |

No personal data is requested before the user acts.

## Search

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> loading: query submitted
  loading --> results: ≥1 source ok
  loading --> partial: some sources failed
  loading --> empty: all ok, zero results
  loading --> error: all sources failed
  results --> loading: filter or page change
  partial --> results: retry succeeds
  error --> loading: retry
  empty --> [*]
```

| State | UI |
|---|---|
| Idle | Recent queries (in memory only), suggested genres |
| Loading | Result skeletons, filter bar enabled, "Searching…" |
| Results | Cards with poster, title, year, kind badge, source badge, "Add" button |
| Partial | Banner: "Some sources didn't respond. Results may be incomplete." with source list |
| Empty | "Nothing in the catalog yet." with a "Search providers" action; "No provider had a match." after a live fetch |
| Error | The API problem detail (catalog unavailable, or no source could answer) with retry; catalog rows stay visible when only the live fetch fails |
| Live limit | "Live search limit reached. Try again in N seconds." from `Retry-After` |

Rules:

- Debounce input 300 ms; cancel in-flight requests with `AbortController`.
- Filters are URL state so a search is shareable and back/forward titles.
- Source badges are always visible; no silent merging.
- Attribution is rendered under the results.
- Submitting reads the catalog. "Search providers" runs the explicit live fetch, which needs a
  session and is limited to 10 per user per hour. Live results are appended by `source:externalId`
  so catalog rows stay visible.
- The state diagram above describes the live fetch; a catalog submit goes straight to results or
  empty.

## Title detail (guest)

| State | UI |
|---|---|
| Loading | Poster skeleton + title shimmer |
| Success | Poster, title, original title, year, kind, runtime/episodes/pages, genres, countries, platforms, overview, external rating, source link |
| Not found | "We don't have this title." with a search link |
| Error | Retry, plus the rest of the page still renders |
| Already on list (signed in) | Status chip and "Edit entry" instead of "Add" |

Guests clicking "Add" go to sign-in with a return intent.

## Sign-in gate (the critical flow)

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant M as Inbox

  U->>W: click Add (guest)
  W->>W: store pending title in memory + return URL
  W->>U: sign-in sheet
  U->>W: email
  W->>A: POST /auth/email/request
  A-->>W: 202 generic
  W->>U: "Enter the 6-digit code"
  U->>M: open email
  U->>W: enter code
  W->>A: POST /auth/email/verify
  A-->>W: 200 + cookie
  W->>W: resume pending title
  W->>A: POST /entries
  A-->>W: 201 entry
  W->>U: entry editor with saved status
```

Rules:

- The pending title lives in memory only; if the user reloads, they return to the title detail and
  re-add. No `localStorage` draft (deliberate decision).
- The code screen shows a countdown, a resend button disabled for 60 s, and "Wrong email?".
- After sign-in, land exactly where the user was going.

| Sign-in state | UI |
|---|---|
| Idle | Email field, "Continue with email" |
| Sending | Button spinner, field disabled |
| Code sent | Six single-digit inputs, paste support, countdown, resend |
| Wrong code | Inline error, attempt counter, inputs retained |
| Expired | "That code expired." + resend enabled |
| Rate limited | Countdown, no resend |
| Error | "Something went wrong. Try again." with retry |
| Success | Sheet closes, original intent resumes |

## My list

| State | UI |
|---|---|
| Loading | Card skeletons in the current density |
| Empty | "Your shelf is empty" with a Discover CTA and an import link |
| Populated | Status pills with counts, medium filter, sort, grid or compact density |
| Filtered empty | "Nothing matches these filters" with a reset action |
| Error | Inline problem message; already-loaded rows stay visible |

- "Pick up where you left off": up to three `watching`/`reading` entries, most recently updated
  first. Selecting one clears the filters, scrolls to that card and highlights it.
- Views: **Continue** (`watching` + `reading`), **Finished this year** (`completed` with `finishedAt`
  in the current calendar year; a completed row without a date falls back to `updatedAt`),
  **Favourites** (`isFavorite`), **Recently added** (`createdAt` within 30 days). Each shows a count.
  They sit in the desktop sidebar and, on mobile, at the top of the filter sheet. Favourites can read
  0 until the favourite toggle ships: the `is_favorite` column already exists, the UI does not yet
  write it.
- An active view shows as a dismissible chip before the status pills, so the shelf never looks
  filtered for no reason.
- Sidebar **This year** card: finished count with a ring against the whole shelf, then in progress,
  rated and pages read. Pages read sums `progress` for books only; manga progress is chapters. All of
  it is computed from the loaded entries; no extra endpoint.
- Status pills: All, Planned, Watching, Reading, Completed, On hold, Dropped, each with a count.
  These are the only status filter; the sidebar never repeats them.
- Marking an entry `completed` records `finishedAt` as today; moving it out of `completed` clears the
  date. The PATCH accepts a date-only string (`YYYY-MM-DD`), matching the API contract.
- Grid card: cover with a kind badge, title, year · country · source badge, status select, rating,
  progress with a bar. Compact density is a single-line row with the same fields.
- Changing status patches in place, so the card never leaves its position and the shelf does not
  jump. It disappears only when the active status filter no longer matches it.
- Medium filter: All kinds, Film, Series, Anime, Book, Manga. Sort: recently updated, title A–Z,
  rating.
- The source badge (TMDB, AniList, Open Library) is always shown; the kind badge stays visible on
  hover instead of being covered.
- Notes, progress/rating editing and dedicated country/genre filters are not in the UI yet (M7).

## Entry editor

- Status segmented control; changing to `completed` offers "Set progress to the end?".
- Progress stepper with a numeric input; bounded by episodes/pages when known.
- Rating 1–10 with a clear "no rating" state.
- Notes with a 2,000-character counter.
- Dates optional; `finished_at` auto-suggested when status becomes `completed`.
- Save is explicit; optimistic update with rollback on failure.
- Unsaved changes prompt on navigation.

| State | UI |
|---|---|
| Saving | Button disabled + spinner, fields still readable |
| Saved | Toast "Saved", row updated |
| Conflict | "This entry changed elsewhere." with reload |
| Validation | Field-level messages, focus moves to first error |
| Offline | "You're offline. Changes aren't saved." with retry |

## Import

```mermaid
stateDiagram-v2
  [*] --> choose
  choose --> uploading: file or username
  uploading --> reviewing: parsed summary
  reviewing --> running: confirm
  running --> done: completed
  running --> failed: fatal error
  done --> reviewing: fix unmatched
  failed --> choose: retry
```

| State | UI |
|---|---|
| Choose | Source picker with format hints and a privacy note |
| Uploading | Progress bar, cancel |
| Reviewing | "Found 1,082 titles · 1,074 matched · 8 need review" |
| Running | Live counts, safe to leave the page |
| Done | Summary, link to list, unmatched review |
| Failed | Reason, retry, no partial writes |
| Empty file | "That file had no rows we recognised." |

## Wrapped

| State | UI |
|---|---|
| Loading | Panel skeletons |
| Success | Cards: totals, top genres, top countries, favourites, time/pages |
| Not enough data | "Add a few titles to see your year." |
| Error | Retry; other panels still render |
| Share | Image preview, download, copy link (link is public only if opted in) |

## Settings

- Display name, avatar (optional).
- Sessions/devices list with revoke.
- Export data (JSON download).
- Delete account (typed confirmation, clear consequences).
- Sign out.

## Appearance

- Theme: Light, Dark or System. System follows the operating system and updates live; while System is
  selected the dialog states which one it is currently resolving to.
- Accent: Forest, Indigo, Plum, Clay, Ocean, or Custom. The accent tints the neutral surfaces (page,
  cards, lines, muted text), not only the actions.
- Custom colour: the hue is kept and the shade is adjusted until it clears 4.5:1 against the tinted
  surface and page; the dialog reports the measured ratio.
- Density: Grid or Compact (Compact applies to My list only).
- Preferences are stored per device (`localStorage`) and applied before first paint; they are not
  synced to the account.
- Semantic status colours (reading amber, dropped red) are fixed and do not follow the accent.

## Copy rules

- Sentence case everywhere.
- Buttons are verbs: "Add to list", "Save", "Resend code".
- Errors say what happened and what to do next; never blame the user.
- No exclamation marks; no "Oops".
- Never say "email not found" (enumeration); say "If that email can sign in, a code is on its way."

## Empty-state inventory

| Surface | Empty message |
|---|---|
| My list | "Nothing here yet. Search for something you've watched or read." |
| Search | "No matches. Try a shorter title or fewer filters." |
| Wrapped | "Not enough data for this year yet." |
| Import history | "No imports yet." |
| Favourites | "No favourites picked." |

## Acceptance checks

1. Every state above exists in the component and is reachable in Storybook or a test.
2. Guest can search, filter, paginate and open a detail page without signing in.
3. Guest cannot create an entry; the sign-in gate preserves intent.
4. Reloading mid-sign-in does not lose data silently; the user is told to re-add.
5. All async actions have a loading, success and error treatment.
6. Keyboard-only user can complete search → sign in → add → edit.

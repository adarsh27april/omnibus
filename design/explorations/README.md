# Omnibus UI exploration

Four visual directions for the mixed-media tracker, built as static HTML/CSS so they can be
opened, compared and argued about without touching the application.

> **Scope.** This folder is additive research. No file under `apps/`, `packages/`, `db/`,
> `docs/` or any package manifest was changed. Nothing here is wired to the API. The mockups use
> real posters and metadata sampled from the local API, but every interaction is static.

> **Update (5 Dec 2026):** **Shelf is the selected direction.** It now ships a real dark edition and
> a five-preset accent system, persisted per device. Each accent also tints the neutral surfaces, so
> the whole page changes temperature — not just the buttons. The token contract, contrast table and
> port notes are in [`shelf/appearance.md`](./shelf/appearance.md).

- **Branch:** `ui-exploration`
- **View:** `cd design/explorations && python3 -m http.server 8765`, then open
  `http://localhost:8765/reading-room/list.html`. Opening the files directly also works, but the
  Google Fonts and poster URLs need a network connection.
- **Recommendation:** [`recommendation.md`](./recommendation.md)

---

## 1. What was studied

The goal was not to copy a competitor. It was to find the repeated decisions behind trackers that
work, then test how those decisions survive contact with **five media at once**.

### Media trackers

| Product | Core object | What it does well | What to take for Omnibus |
|---|---|---|---|
| **Letterboxd** | Film | Posters first; diary, lists and reviews make taste legible; watchlist is a first-class state | Cover-led grid, quiet chrome, one clear primary action per card |
| **Trakt** | Film + TV | Episode progress, calendar, "up next", scrobbling | Progress as a unit, not a percentage; a continue surface |
| **Serializd** | TV | Season/episode structure, ratings, comments, profile stats | Season and episode context without a separate product |
| **AniList** | Anime + manga | Dark default, cover grid, score distributions, chapter/volume progress | Two progress units, score context, status vocabulary |
| **MyAnimeList** | Anime + manga | Extremely dense table lists that still scan at 1,000 rows | Tabular status/progress/score columns; sortable density |
| **Goodreads** | Books | Shelves, currently-reading, progress updates, reviews | Shelf language and a visible "reading" state |
| **The StoryGraph** | Books | Mood/pace filters, reading stats, half/quarter stars | Discovery by feel, not only by genre; stats with personality |
| **Backloggd** | Games | Diary loop, compact cover cards, lists | A logging loop that is faster than a form |
| **RateYourMusic** | Music | Genre taxonomy, rating distributions, charts | Ratings with context; rigorous catalogue metadata |
| **JustWatch** | Availability | Provider filters, "where to watch", poster rows | Source transparency as a UI feature |
| **IMDb** | Film + TV | Deep metadata, ratings with vote counts, watchlist | Information architecture and rating context |

### Non-media trackers

| Product | What it does well | What to take |
|---|---|---|
| **Notion** | Content-first canvas, restrained chrome, database views | Let the collection be the interface; chrome recedes |
| **Linear** | Keyboard-first speed, crisp type, consistent status language | Fast status changes, command-palette thinking, tight labels |
| **Things** | Calm spacing, tactile completion, progressive disclosure | Warmth without decoration; one thing at a time |
| **Readwise** | Resurfacing saved reading, serif accents, daily review | A reason to come back that is not "add more" |

**Method and limits.** Public product surfaces, public screenshots and documented behaviour were
reviewed; signed-in-only surfaces were not scraped. No competitor pixels were traced. This is a
pattern study, not a usability benchmark: no participant testing, no analytics, and no Safari or
Firefox pass beyond the Chromium screenshots.

---

## 2. Patterns that repeat

1. **The cover is the content.** Every successful tracker lets artwork carry the colour and keeps
   the interface close to monochrome. The chrome should disappear behind the shelf.
2. **Status, progress and rating are three different things.** Products that merge them ("watched"
   as both state and completion) become ambiguous the moment a second medium appears.
3. **Every medium counts differently.** Episodes, pages, chapters and minutes cannot share one
   progress bar without a label and a unit. A percentage alone is not enough.
4. **Density is a feature, not a failure.** MAL and RateYourMusic look dated but remain useful at
   scale. Calm grids look better but stop working at 1,000 titles. The answer is usually a view
   toggle, not a compromise.
5. **Source attribution is rare.** Most trackers hide where metadata came from. Omnibus already has
   to show partial results; making the source visible is a differentiator, not a debug detail.
6. **Dark is the default for video and anime, light for books.** A mixed-media product has to pick
   a neutral base and offer the other mode as a real, tested theme.
7. **One primary action.** Add, log, or update. Everything else belongs behind a second click.
   Hover-only actions are acceptable on desktop but must be visible on touch.
8. **Rating scales leak.** Five stars, ten points and 100-point scores are not interchangeable.
   The scale has to be visible wherever a score appears.

### Where mixed media breaks the patterns

| Dimension | Film / series | Anime / manga | Books | Design consequence |
|---|---|---|---|---|
| Verb | Watched, watching | Watched, reading (manga) | Read, reading | Keep one canonical status set, show a per-kind label |
| Progress | Minutes, episodes, seasons | Episodes, chapters, volumes | Pages, percent | Progress row needs a unit slot, not a fixed string |
| Cover | 2:3 poster | 2:3 poster or manga cover | 2:3-ish, often with white margins | One frame, two fitting modes (cover / contain on a mat) |
| Metadata | Year, runtime, country | Year, episodes, studio | Year, pages, publisher | Show only the two most useful facts per card |
| Rating | 5 stars or 10 points | 10 points or 100 | 5 stars or 10 points | Always print the denominator |
| Expectation | Cinematic, dark | Dense, dark, fandom-native | Calm, light, literary | Neutral paper or neutral dark; avoid a genre costume |

---

## 3. The four directions

Each direction has one `style.css`, one `list.html` and one `discover.html`. The pages share the
same 13-title library, the same seven Demon Slayer search results, the same states, and the same
keyboard/reduced-motion rules, so the comparison is about design, not content.

| # | Direction | Temperature | Density | Best at | Build effort |
|---|---|---|---|---|---|
| 1 | **Reading Room** | Warm paper | Medium | Identity, books + film, daylight | Medium |
| 2 | **Index** | Cool grey | High | Large libraries, scanning, data honesty | Low–medium |
| 3 | **Shelf** | Pale sage | Medium | Friendliness, mobile, mixed-media equality | Medium |
| 4 | **Backlot** | Near-black | Medium–high | Posters, video/anime, first impression | Medium–high |

---

### Direction 1 — Reading Room

*A private print catalogue. Warm paper, serif authority, oxblood ink, thin rules.*

**Files:** [`reading-room/list.html`](./reading-room/list.html) ·
[`reading-room/discover.html`](./reading-room/discover.html) ·
[`reading-room/style.css`](./reading-room/style.css)

[![Reading Room list](./reading-room/list.jpg)](./reading-room/list.jpg)

**Typography**
- Display: **Fraunces** 600/700, tight tracking (−0.03 to −0.045em) for the masthead, page title
  and card titles.
- Body: **Inter** 400/500/600 at 15px/1.55; metadata at 10–11px, uppercase and letter-spaced for
  labels only.

**Palette and contrast (light / dark)**

| Token | Light | Ratio | Dark | Ratio |
|---|---|---|---|---|
| Paper / background | `#f4ede1` | — | `#1b1713` | — |
| Ink | `#26201a` | 13.84:1 | `#f2e9db` | 14.81:1 |
| Muted | `#6e655a` | 4.91:1 | `#bcb0a0` | 8.36:1 |
| Accent (oxblood) | `#9e3d24` | 5.74:1 | `#e8a081` | 8.30:1 |
| On accent | `#fffdf8` | 6.56:1 | `#241a13` | 7.93:1 |

All body and control pairs pass WCAG AA. The gold used for warning borders is decorative; it is
never the only carrier of text.

**Layout**
- **1440:** 1240px measure, 5-column cover grid, three "In progress" cards, underlined status tabs,
  two compact selects at the right.
- **1024:** 4 columns. The header subtitle remains; below 960 it hides and the continue cards
  become a snap-scrolling row.
- **390:** 2 columns; the masthead wraps into two rows; tabs scroll horizontally; sort/kind controls
  go full-width; continue cards become a horizontal strip.

**Component treatment**
- Cards are prints: square-ish corners (3–6px), a thin hairline, no shadow, cover edge-to-edge with
  the kind set as a small caption over the image.
- Status is a text select with a coloured dot, not a badge. The verb and the count are always
  visible.
- Progress is a 3px rule under the metadata, with the unit (`episodes`, `pages`, `chapters`) spelled
  out.
- Buttons are rectangular, 1px border, oxblood fill for the single primary action.
- Discover results are editorial rows: 94px cover, serif title, two-line deck, score on the right,
  and a bordered "Add" button.

**Dark mode.** "Night edition": warm espresso paper (`#1b1713`), cream ink, apricot accent. It is a
real theme, not an inversion; covers keep their own temperature.

**Motion.** 160–240ms opacity/translate on cards, no parallax, shimmer disabled under
`prefers-reduced-motion`.

**Pros**
- Distinct. It does not look like Letterboxd, MAL or Goodreads.
- Books, films and anime all look deliberate in the same frame.
- Warm paper is comfortable for long sessions and daylight; the dark theme is unusually warm.
- The editorial voice supports reviews, Wrapped and yearly summaries later.

**Cons**
- The literary frame can read as "books first" to anime-native users.
- Serif titles at card size need careful line clamping; long anime arc names wrap to three lines.
- Five columns at 1440 make posters smaller than a dedicated film app would.
- Dense libraries need a second, compact view.

**Effort:** medium. Mostly CSS and type; no new interaction model. A list + discover + states
implementation is roughly 4–6 front-end days once tokens exist.

**More screenshots:** [discover](./reading-room/discover.jpg) ·
[dark list](./reading-room/list-dark.jpg) · [390 list](./reading-room/list-390.jpg) ·
[390 discover](./reading-room/discover-390.jpg)

---

### Direction 2 — Index

*A Swiss catalogue for people with 1,000 titles. Monochrome, mono labels, one electric blue.*

**Files:** [`index/list.html`](./index/list.html) · [`index/discover.html`](./index/discover.html) ·
[`index/style.css`](./index/style.css)

[![Index list](./index/list.jpg)](./index/list.jpg)

**Typography**
- **Archivo** 400–700 for everything readable; 14px body, 600 for titles.
- **IBM Plex Mono** for labels, counts, dates and numerals; 9–10px, uppercase, tracked.
- No display face. Hierarchy comes from size, weight, rules and alignment.

**Palette and contrast**

| Token | Light | Ratio | Dark | Ratio |
|---|---|---|---|---|
| Background | `#f3f3f0` | — | `#0d0e10` | — |
| Ink | `#111214` | 16.86:1 | `#ededed` | 16.50:1 |
| Muted | `#5b5f66` | 5.77:1 | `#a0a4ac` | 7.73:1 |
| Faint | `#686d75` | 4.68:1 | `#7c8189` | 4.93:1 |
| Accent (blue) | `#1f4bff` | 5.38:1 | `#8ca3ff` | 8.09:1 |

**Layout**
- **1440:** 1360px measure; an 8-column table (title, kind, source, progress, rating, status,
  updated, action); a toolbar with filters, count, sort and table/grid toggle; a narrow inline
  "Continue" strip in the page head.
- **1024:** the Updated column drops; kind and source remain in the row. Below 980 they fold into
  the title meta, the facet rail becomes a horizontal strip and the action column narrows.
- **390:** the table becomes stacked rows: cover + title, then a full-width progress bar, then
  status and rating in a bottom row. Tabs and filters scroll horizontally. No card grid is needed.

**Component treatment**
- Rows are separated by a single hairline; no zebra, no shadows, no rounded cards.
- Kind and source are small bordered labels; source is always visible, never merged away.
- Status is a tiny select with a status dot; the control is visible at rest, so touch and keyboard
  users never need hover.
- Progress prints `38 / 62` and `61%` at the ends of a 2px rule.
- The only accent moment is the active tab underline, the focus ring and the primary button.
- Discover uses a persistent left facet rail on desktop and a chip row on mobile.

**Dark mode.** Near-black (`#0d0e10`) with the same electric blue lightened to `#8ca3ff`. Tables
remain readable because the rules and type scale do the work, not colour.

**Motion.** Minimal: row hover tint, skeleton shimmer, no card lift.

**Pros**
- Scales to a real library without redesigning.
- The fastest direction to scan for status, progress and source.
- Cheapest to build and easiest to keep accessible.
- Makes partial results and source provenance look intentional.
- Strong foundation for stats/Wrapped tables later.

**Cons**
- Cold. It reads as a database before it reads as a place for culture.
- Small covers reduce the emotional pull of posters.
- The table needs a well-designed mobile transformation to avoid feeling like a spreadsheet.
- Least differentiated from generic admin/product UI.

**Effort:** low–medium. The table and stacked mobile rows are straightforward; the cost is in
getting the column rhythm and the mobile reflow right. Roughly 3–5 front-end days.

**More screenshots:** [discover](./index/discover.jpg) · [dark list](./index/list-dark.jpg) ·
[390 list](./index/list-390.jpg) · [390 discover](./index/discover-390.jpg)

---

### Direction 3 — Shelf

*A calm, tactile library. Sage paper, rounded cards, a persistent sidebar, one warm green.*

**Files:** [`shelf/list.html`](./shelf/list.html) · [`shelf/discover.html`](./shelf/discover.html) ·
[`shelf/style.css`](./shelf/style.css) · [`shelf/app.js`](./shelf/app.js)

**Sidebar: what it holds.** Status filters already sit in the page pills, so a second status list in
the sidebar would repeat them. The study
[`shelf/sidebar-options.html`](./shelf/sidebar-options.html) compares five jobs for that slot —
nothing (A), smart views (B), medium (C), yearly stats (D) and collections (E) — without changing
the page. **Chosen: F — views with the This year card underneath.** Views are cross-status intents
(Continue, Finished this year, Favourites, Recently added); the card summarises the year. Status
stays in the top pills.

[![Sidebar: views and this year](./shelf/sidebar-f.jpg)](./shelf/sidebar-f.jpg)

[![Shelf list](./shelf/list.jpg)](./shelf/list.jpg)

**Typography**
- Display: **Bricolage Grotesque** 600/700 for the brand, page title and card titles; slightly
  tight tracking.
- Body: **DM Sans** 400–600 at 14px/1.5. Friendly, round, highly legible.
- Metadata (year, country, source), status and progress are **11–12px**, not micro-type. Source
  badges are 9.5px uppercase; kind badges are 10px (9.5px on result covers). Nothing that carries
  metadata or state drops below 11px.

**Palette and contrast**

| Token | Light | Ratio | Dark | Ratio |
|---|---|---|---|---|
| Background | `#edf1e7` | — | `#161b15` | — |
| Surface | `#fafbf5` | — | `#1e241d` | — |
| Ink | `#20261f` | 13.50:1 | `#edf2e8` | 15.37:1 |
| Muted | `#5c675c` | 5.17:1 | `#aeb9aa` | 8.59:1 |
| Faint | `#626e5b` | 4.70:1 | `#859182` | 4.81:1 on surface |
| Forest | `#2c6448` | 6.95:1 with white | `#8fc7a8` | 9.07:1 |

**Accent presets.** Five accents, each with a light and a night variant. The accent is used for
primary actions, active navigation, progress and focus; semantic status colours (reading amber,
dropped red) never change with it. The accent also **tints the neutral surfaces** — page, cards,
lines, muted text — so Indigo gives a cool grey-blue page, Plum a mauve page, Clay a warm sand page
and Ocean a cyan page; Forest keeps the original sage. Every pair passes AA — the lowest is Clay on
its own soft tint at 4.79:1.

| Accent | Light | Dark | Light on surface | Dark on surface |
|---|---|---|---|---|
| Forest | `#2c6448` | `#8fc7a8` | 6.68:1 | 8.23:1 |
| Indigo | `#3d4f9f` | `#b3bdff` | 7.08:1 | 9.20:1 |
| Plum | `#7a2f63` | `#eaaed8` | 8.27:1 | 9.04:1 |
| Clay | `#a2482e` | `#f2ae95` | 5.72:1 | 8.64:1 |
| Ocean | `#0f5e73` | `#8fd0e0` | 7.04:1 | 9.21:1 |

**Layout**
- **1440:** 244px sidebar + 1220px content; 4-column card grid; a three-card "Pick up where you
  left off" strip; status pills and a grid/compact toggle above the shelf.
- **1024:** the sidebar stays at 244px and the grid drops to 3 columns; below 1000 the sidebar
  becomes a sticky top bar and the continue strip becomes a horizontal scroller.
- **390:** 2 columns; a fixed bottom navigation; the sidebar becomes a logo row with an appearance
  trigger in the topline; status and rating stack inside each card; remove buttons are always
  visible. The filter pills collapse into a sticky "All titles · 13" button that opens a bottom
  sheet.

**Component treatment**
- Cards are soft objects: 16–18px radius, a 1px sage border, a barely-there shadow, 9px inner
  padding, 12px cover radius.
- Status is a rounded pill with an 8px coloured dot and a native select; the label is ink, not
  muted, so the current state reads at a glance.
- Rating sits at the right of the status row; progress is a 5px rounded bar with an 11px label.
- A grid/compact toggle switches the shelf to 44px-cover rows for large libraries; the choice is
  remembered.
- The sidebar carries status counts, so filtering is visible before it is used.
- Appearance opens a native dialog with theme (Light / Dark / System), five accent swatches and a
  custom colour. A custom colour is auto-corrected in shade until it clears 4.5:1; the dialog shows
  the resulting ratio. Preferences persist on the device.
- On mobile the filter pills become a sticky bottom sheet with status dots, kind and sort.
- Discover uses a tinted hero card, a large pill search field, kind chips and two-column result
  cards. Kind badges sit on the cover, matching My list.

**Dark mode.** A real night edition, not an inversion: each accent has its own green-black,
blue-black, plum-black, sand-black or cyan-black surface family, muted text and a lifted accent.
Theme is Light / Dark / System and is remembered on the device; System follows the OS live and the
dialog says which one it is currently showing. The accent applies to actions,
progress and focus in both themes, and sets the temperature of the paper too. See
[`shelf/appearance.md`](./shelf/appearance.md).

**Motion.** Card lift 2–3px and a slow cover scale on hover; covers fade in on load; buttons take a
1–2px press; the grid/compact switch uses a view transition. All of it is removed under reduced
motion.

**Pros**
- The friendliest and most immediately usable direction.
- Treats every medium equally: a book card and a film card have the same anatomy.
- Strong mobile behaviour; the bottom nav and two-column shelf feel native.
- Low cognitive load for a casual user; status is always visible.
- The sidebar gives status, tools and account a stable home.

**Cons**
- The most generic "modern app" of the four; it could be a habit tracker.
- 13 cards already make a long mobile page; 500 would need a different browse mode.
- Sidebar chrome costs horizontal space at 1024.
- Rounded everything can soften the hierarchy too much; posters do the heavy lifting.

**Effort:** medium. The shell, card variants and mobile navigation are the work; no novel
interactions. Roughly 4–6 front-end days.

**More screenshots:** [discover](./shelf/discover.jpg) · [light indigo](./shelf/list-light-indigo.jpg) ·
[light plum](./shelf/list-light-plum.jpg) · [light clay](./shelf/list-light-clay.jpg) ·
[light ocean](./shelf/list-light-ocean.jpg) · [dark forest](./shelf/list-dark.jpg) ·
[dark indigo](./shelf/list-dark-indigo.jpg) · [dark plum](./shelf/list-dark-plum.jpg) ·
[dark clay](./shelf/list-dark-clay.jpg) · [dark ocean](./shelf/list-dark-ocean.jpg) ·
[compact rows](./shelf/list-compact.jpg) · [dark ocean discover](./shelf/discover-dark-ocean.jpg) ·
[appearance](./shelf/appearance.jpg) · [custom accent](./shelf/appearance-custom.jpg) ·
[390 list](./shelf/list-390.jpg) · [390 filters](./shelf/filters-390.jpg) ·
[390 appearance](./shelf/appearance-390.jpg) · [390 discover](./shelf/discover-390.jpg)

---

### Direction 4 — Backlot

*A private screening room. Near-black, amber cue light, posters as frames.*

**Files:** [`backlot/list.html`](./backlot/list.html) ·
[`backlot/discover.html`](./backlot/discover.html) · [`backlot/style.css`](./backlot/style.css)

[![Backlot list](./backlot/list.jpg)](./backlot/list.jpg)

**Typography**
- Display: **Space Grotesk** 500/600 for titles and the wordmark; geometric but not cold.
- Body: **Inter** 400/500 at 14px/1.55; metadata at 10–11px.
- Labels and scores use the display face; the contrast between wide-tracked caps and tight titles
  does most of the branding.

**Palette and contrast (dark default)**

| Token | Dark | Ratio | Light ("day session") | Ratio |
|---|---|---|---|---|
| Background | `#0a0b0e` | — | `#f5f2ea` | — |
| Surface | `#121419` | — | `#fffdf8` | — |
| Text | `#f3f1ec` | 17.43:1 | `#17181c` | 15.86:1 |
| Muted | `#a6abb5` | 8.54:1 | `#5d6168` | 5.56:1 |
| Faint | `#767c88` | 4.69:1 | `#666b73` | 4.79:1 |
| Amber | `#f5b841` | 11.07:1 | `#8a5a00` | 5.30:1 |
| On amber | `#151006` | 10.66:1 | `#fffdf8` | 5.83:1 |

**Layout**
- **1440:** 1280px measure; a full-bleed continue hero with a blurred backdrop and poster; 5-column
  grid; chips + selects; a 3-up state row.
- **1024:** 4 columns; the search field narrows and the hero poster shrinks. Below 980 the hero
  poster hides and result rows keep a 136px action column.
- **390:** 2 columns; hero becomes a compact card; quick edit/remove actions are permanently
  visible; result rows stack their score/action beneath the text.

**Component treatment**
- The hero is the only large surface: 14px radius, a blurred still, a dark gradient, one amber
  primary action.
- Cards are frames: 8px radius, 1px border, a kind badge, and a hover overlay that reveals
  Edit/Remove without moving the layout.
- Status is a compact select with a coloured dot; rating is a display-face numeral with a small
  denominator.
- Source status uses tiny pips (green = ok, amber = timeout) next to the result count.
- The partial-results notice is a left-amber rule, not a full-width alarm.

**Dark mode.** Dark is the design; the light "day session" keeps the same hierarchy with warm
paper and a dark amber. The hero stays dark in light mode on purpose: it is a screening card, not a
theme surface.

**Motion.** Slow cover scale (450ms) and overlay fade; no autoplay, no parallax; reduced motion
disables both.

**Pros**
- Posters look their best; the first impression is strong.
- Matches the expectations of film/anime users without becoming a clone of either.
- The continue hero gives the app a reason to open beyond the list.
- Amber is a warm, distinctive accent that survives on dark.
- Source pips and the partial banner turn a backend constraint into a designed state.

**Cons**
- Books and manga read as darker, less inviting objects in a cinema.
- Dark-by-default can alienate daylight/book users and makes long text less comfortable.
- Bright posters fight the amber chrome; image quality matters more.
- Two themes double the contrast/QA surface.
- The most expensive direction to build and maintain.

**Effort:** medium–high. Hero image treatment, hover overlays, dual themes and the discover row
system add up. Roughly 6–8 front-end days.

**More screenshots:** [discover](./backlot/discover.jpg) · [light list](./backlot/list-light.jpg) ·
[390 list](./backlot/list-390.jpg) · [390 discover](./backlot/discover-390.jpg)

---

## 4. Side-by-side

| | Reading Room | Index | Shelf | Backlot |
|---|---|---|---|---|
| First impression | Literary, confident | Precise, archival | Calm, friendly | Cinematic |
| Covers | Large, equal | Small, functional | Large, soft | Largest, hero |
| Scans 1,000 titles | No (needs a table view) | Yes | No | No |
| Mixed-media neutrality | High | High | High | Low–medium |
| Daylight comfort | High | High | High | Low |
| Dark mode quality | High | High | High | Native |
| Mobile effort | Low | Medium | Low | Medium |
| Build effort | Medium | Low–medium | Medium | Medium–high |
| Differentiation | High | Low–medium | Low | High |
| Risk | "Books-first" read | "Database" feel | "Generic app" feel | Books feel secondary |

---

## 5. Accessibility and engineering notes

- **Contrast:** documented body/control pairs pass AA (lowest 4.68:1; most are above 5:1). Warning
  borders and status dots are never the only signal — every state also has a word.
- **Focus:** a 2px visible ring with an offset on every interactive element; the skip link is the
  first tab stop.
- **Keyboard:** native `select` elements for status, native checkboxes for facets, labelled search
  inputs, no div-buttons. Tabs are buttons with `aria-current`; a full tab implementation would use
  the roving-tabindex pattern.
- **Motion:** all four respect `prefers-reduced-motion`; no autoplaying video or parallax.
- **Touch:** desktop controls are compact (25–34px). Mobile rows keep at least 34px, and the 390
  layouts promote hover-only actions to visible. A full 44px target pass is still required before
  shipping.
- **Images:** posters are remote URLs (`image.tmdb.org`, `s4.anilist.co`,
  `covers.openlibrary.org`). Production needs width/height or aspect-ratio boxes to avoid layout
  shift, plus a neutral fallback for missing covers.
- **No build step:** plain CSS, one tiny inline theme toggle per page. Fonts come from Google
  Fonts. Files are intentionally framework-free so they can be deleted after the decision.
- **Screenshots:** full-page Chromium captures at 1440 and 390, JPEG q90 to keep the folder under
  10 MB. Dark/light variants are included for the list page.

---

## 6. What this exploration does not decide

- The final brand palette (the recommendation keeps magenta; the mockups use direction-specific
  accents).
- Whether a table/grid toggle ships in v1 or waits for the library to grow.
- What the sidebar's second group holds once status moves to the page pills. **Settled:** views
  (Continue, Finished this year, Favourites, Recently added) with a This year card underneath — see
  [`shelf/sidebar-options.html`](./shelf/sidebar-options.html) for the comparison that led there.
- The rating scale (the data model allows a number; the UI still needs a single display rule).
- Season/episode sub-models, import UX and Wrapped are out of scope here.
- Real-device testing, RTL, Japanese typography and print styles remain open.

Start with [`recommendation.md`](./recommendation.md) for the proposed next step.

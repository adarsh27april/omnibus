# Recommendation

> **Update (5 Dec 2026):** The human chose **Shelf**, not Reading Room. Shelf now has a real dark
> edition and a five-preset accent system, persisted per device; each accent also tints the neutral
> surfaces. See [`shelf/appearance.md`](./shelf/appearance.md). Reading Room's type discipline and
> Index's compact table remain optional borrows. The analysis below is kept as the original
> recommendation.

**Ship Direction 1, Reading Room — with the current brand's magenta kept as the interaction
colour, and Index's compact table available as a second view for large libraries.**

Reading Room is the only direction that treats a film, a book and an anime arc as equally
legitimate objects without becoming a database. It also extends what Omnibus already is — paper,
ink, rules and a catalogue voice — instead of replacing it with a dark media app or a generic
rounded dashboard. Its weakness is density, and that is solved with a view toggle, not by
redesigning the identity.

![Reading Room list](./reading-room/list.jpg)

---

## Why this one

1. **It continues the existing identity.** The current app is already a printed catalogue: paper
   `#e9ece4`, black ink, heavy rules, a magenta register mark. Reading Room is the same idea with
   better typography and calmer spacing. Users would recognise the product; competitors would not.
2. **It is genuinely mixed-media.** A 2:3 frame, a title, one meta line, a status and a unit-aware
   progress row work for *Breaking Bad*, *Dune: Part Two*, *Jujutsu Kaisen 0*, *The Hobbit* and
   *Bāhubali* without special cases.
3. **It reads well in daylight and at night.** Warm paper is comfortable for books and long
   sessions; the espresso night edition is calmer than pure black and still lets posters glow.
4. **It has a voice.** The editorial frame gives reviews, Wrapped, yearly summaries and import
   stories somewhere to live. Index and Shelf would need a second visual language for those.
5. **It is the lowest conceptual risk.** No new navigation model, no dual-theme-first design, no
   cinema costume. The work is typography, spacing and one card anatomy.

**The honest trade-off:** Reading Room is slower to scan than Index at 1,000 titles. That is why
the recommendation includes a compact table view. Without it, the direction does not scale.

---

## What to keep from the current app

- **Paper and ink as the base.** The interface should still feel printed, not glassy.
- **Magenta as the interaction colour.** It is the most recognisable part of the current brand.
  Keep it for primary actions, active tabs and focus; do not spread it across decoration.
- **The heavy rule as a structural device.** Use it once, under the masthead, instead of around
  every card.
- **Catalogue language.** "My list", "In progress", counts, source labels, "13 titles saved".
- **Source honesty.** The source badge and the partial-results banner stay; they are product
  features, not debug UI.

---

## Token migration

| Current | Proposed | Why |
|---|---|---|
| `--paper #e9ece4` | `#f4ede1` | Warmer paper; same print idea, less clinical. Keep the grey-green only if brand recognition demands it. |
| `--panel #fbfcf8` | `#fcf8f1` | A sheet on the desk, not a white card. |
| `--ink #000` | `#26201a` | Softened ink; 13.84:1 on paper, still emphatic. |
| `--muted #4d524c` | `#6e655a` | 4.91:1 on paper; passes AA. |
| `--magenta #e4007f` | `#c40069` light / `#ff6fb5` dark | The original magenta is 3.92:1 on paper. The darker mix keeps the hue and passes AA (5.08:1); the dark-mode tint is 6.95:1. |
| `--cyan #00a0e9` | `#006b95` for text / `#0079a8` for dots | The original cyan is 2.50:1 on paper. Keep cyan only for source indicators, never body text. |
| `--yellow #ffe100` | `#ffe100`, background only | Ink on yellow is 12.29:1. Use it as a highlight behind text, never as text or a 6px dot. |
| `--rule 3px solid` | `1px var(--line)` + one 3px masthead rule | Keep the gesture, remove the grid of boxes. |
| `--display "Dela Gothic One"` | `"Fraunces"` (Dela for the wordmark only) | Dela is a sign, not a reading face. Fraunces gives authority at large sizes. |
| `--body "Zen Kaku Gothic New"` | `"Inter"`, Zen Kaku fallback | Inter is more legible at 10–15px; Zen Kaku still covers CJK glyphs cleanly. |
| radius `2px` | `4–6px` | Enough softness to feel contemporary; not a bubble. |

The mockup keeps an oxblood accent to test the layout without brand attachment. In production the
accent becomes the AA-safe magenta above; the rest of the palette is unchanged.

---

## Top five changes before build

1. **Make magenta accessible, not decorative.** `#c40069` for primary buttons, active tabs and
   focus on paper; `#ff6fb5` on the night edition. Yellow remains a progress highlight; cyan
   remains a source indicator.
2. **Set the type system once.** Fraunces 600/700 for the masthead, page title and card titles;
   Inter 400/500 for body and controls; IBM Plex Mono (or Inter tabular numerals) for counts and
   progress. Dela Gothic survives only in the `OMNIBUS` wordmark.
3. **Add the Index table as a "Compact" view.** Same tokens, same status control, eight columns,
   available through the existing view toggle. Switch automatically for libraries above roughly
   150 entries, and remember the choice per user.
4. **Make progress honest per medium.** Define a unit map (episodes, chapters, pages, minutes) and
   render it in the progress row. Never show `0 / 0` or a bare percentage; use "Not started" or
   "No count" when the source has no total.
5. **Raise the mobile floor.** 44px targets for status, add and remove on touch; hover-only actions
   become visible below 720px; the tab strip gets a scroll affordance instead of a hard cut.

Optional sixth, if scope allows: borrow Backlot's source-status pips for the Discover meta row.
They turn a partial result into a designed state rather than an apology.

---

## What to borrow from the other directions

| From | Borrow | Do not borrow |
|---|---|---|
| **Index** | The table view, mono labels, the `x / y` + `%` progress rhythm, the visible source column | The all-grey palette and the database feel |
| **Shelf** | The mobile bottom navigation, the status-count sidebar idea, the two-column shelf at 390 | The rounded-card-everything surface and the sage palette |
| **Backlot** | The blurred continue hero, the source pips, the partial-results notice treatment, hover edit/remove | Dark-by-default, the 5-column poster wall, the amber chrome |

The continue strip already exists in Reading Room; keep it. It is the one place where Backlot's
hero treatment can be added later without changing the direction.

---

## Rollout

1. **Record the decision** in `docs/product-specs/11-decision-log.md` before writing UI code. This
   exploration is not a decision by itself.
2. **Freeze scope** to the two screens that exist: list and discover, plus loading/empty/error/
   partial states. Wrapped stays M7.
3. **Land tokens first** — colour, type, spacing, radii, focus ring — in one stylesheet. No
   component library, no CSS-in-JS.
4. **Rebuild the list card and status control.** The status select is the most-used control in the
   product; make it keyboard- and touch-correct before polishing anything else.
5. **Rebuild Discover** with the same result row anatomy and the partial-results banner.
6. **Do the night edition and the compact view** as separate passes, each with the contrast script
   and a 390/1024/1440 check.
7. **Delete or archive the exploration** once the decision is recorded; it is not a second design
   system.

Realistic effort, assuming the existing React app and API stay as they are: **2 design days + 5–7
front-end days + 2 QA days**. The table view is the largest single item; without it, subtract about
2 days, but accept that the direction does not scale.

---

## Acceptance checks

- [ ] Every text pair ≥ 4.5:1; every meaningful UI indicator ≥ 3:1.
- [ ] No horizontal overflow at 390, 1024 or 1440 (verified with a computed `scrollWidth` check).
- [ ] Status can be changed with the keyboard alone; focus is always visible; skip link is first.
- [ ] `prefers-reduced-motion` disables card lift, cover scale and shimmer.
- [ ] Posters reserve a 2:3 box before load; no layout shift; missing covers fall back to a titled
      paper mat.
- [ ] `0 / 0` never renders; every progress value carries a unit.
- [ ] Partial results name the failed source and offer a retry.
- [ ] Dark theme passes the same checks as light; it is not a filter or an inversion.
- [ ] Fonts fall back to system serif/sans without breaking the grid.

---

## Why not the others

- **Index** is the better tool and the weaker product. It scales, it is honest, and it is cheap to
  build — but it would make Omnibus look like an admin panel for culture. Keep its table as a view,
  not as the identity.
- **Shelf** is the safest and the most forgettable. It would ship quickly and test well with casual
  users, but it could be any habit tracker. Borrow its mobile navigation and its calm, not its face.
- **Backlot** gives the best first impression and the worst deal to books. It is the right choice
  only if the audience proves to be video/anime-first; keep its hero and its source pips in the
  backlog either way.

---

## Open questions for the user

1. Is the existing paper/magenta identity a brand constraint, or is it still open? The recommendation
   assumes it is worth keeping.
2. What is the expected library size at launch — tens, hundreds, or imported thousands? That decides
   whether the compact view is v1 or v1.1.
3. Is the rating scale settled (5 stars, 10 points, no rating)? The card has room for one number and
   one denominator; the data model should agree before the UI does.
4. Which medium is expected to dominate? If anime/manga is 70% of entries, Backlot deserves a second
   look despite its book problem.

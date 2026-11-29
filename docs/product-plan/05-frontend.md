# 05 — Frontend

## The idea

Four screens carry the whole product: search, my list, detail, and Wrapped. Keep them fast and
quiet, and reuse the existing manga-magazine aesthetic so the product still feels like the same
brand.

## Information architecture

The top bar holds the logo, a global search box (keyboard shortcut), and a short nav: My List,
Discover, Wrapped and Profile. My List has tabs for all, watching, planned, completed, on hold and
dropped, plus filters for kind, country, genre and sort. Discover is where browsing by category
lives. Profile holds import, privacy and export.

## Screens in words

Search overlay: a single input with results underneath. Each result shows a poster, title, year,
kind, origin country, a source badge and an external rating, with one prominent Add button. Items
already on the list show as added.

My list: a poster grid (and an optional compact table) with the tab strip and filters above it.
Each card shows the poster, title, your rating and a small status marker.

Detail: a side drawer with the poster, core facts, your status and progress controls, your rating,
and a notes box. This is where most returning users spend their time.

Wrapped: the existing year-in-review, now rebuilt from the database so it works for any user and
any mix of media.

## Guest access in the UI

Search, detail and Discover work logged out. My List and every write require a session. When a
guest taps Add, send them to the sign-in page (email, then a six-digit code), then complete the
add and save it to the account. There is no local draft and no merge step, which keeps both the UI
and the data model simpler.

## Look and feel

Keep the newsprint paper, pure ink, magenta and cyan process inks, and the bold display type. The
posters, rules and halftone texture stay. The new screens should feel like more pages of the same
magazine, not a different app.

## Execution plan hooks

- Build a new Vite + React (TypeScript) app that imports the existing CSS tokens.
- Build the search overlay and the add action first, because that is the core loop.
- Build my list with tabs and filters.
- Build the detail drawer with status, progress, rating and notes.
- Build the sign-in gate on the add action and resume the add after login.

## Definition of done

A visitor can search and open details logged out; a signed-in user can add, view their list and
open a detail drawer on desktop and mobile, and the app looks like the same brand as the current
site.

## Open questions

- Hand-rolled components or a small component library?
- Mobile-first or desktop-first for v1?

# Things you need to do

Human action list. The agent cannot do these for you.

## Unblock movie & web-series discovery

- [ ] **TMDB API key** — without it the search source reports `tmdb: disabled`, so Discover only
      returns anime, manga and books. This is the single blocker for adding movies and web series
      through the UI.

  How to get it:

  1. Create a free account at <https://www.themoviedb.org/signup>.
  2. Open <https://www.themoviedb.org/settings/api> and request an API key (developer use).
  3. Put it in `.env` (never commit `.env`):

     ```bash
     TMDB_API_KEY=your_key_here
     ```

  4. Restart the API (`pnpm dev`). `GET /api/health` stays the same; search's source report should
     change from `tmdb: disabled` to `tmdb: ok`.

  Until this is done, the manual workaround was intentionally skipped.

## Before public launch

Pulled from `AGENTS.md` §10 and `docs/product-specs/12-release-and-cutover.md`.

- [ ] Choose the transactional email provider (Resend / Postmark / SES) and the sending domain.
- [ ] Choose the hosting provider and region.
- [ ] Choose the public domain (product name is settled: Omnibus).
- [ ] Choose the license for the new code.
- [ ] Keep the written fork permission; tag the original `v1-original`; credit the author.
- [ ] Decide whether imports ship in v1 or v1.1.
- [ ] Decide whether accounts get multiple profiles.
- [ ] Decide the season/episode sub-model.

## Local environment (already done here)

- [x] Node 20+, pnpm, Docker
- [x] `.env` with `DATABASE_URL`, `REDIS_URL` and local secrets
- [x] `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`
- [x] API on `:3001`, web app on `:5173`

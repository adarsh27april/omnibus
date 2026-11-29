# 03 — Source Adapters

## The idea

Every content source is hidden behind one small interface, so the rest of the app never learns
where a title came from. Adding a new source later is one adapter plus one registry entry, not a
rewrite.

## The normalized result

Each adapter turns whatever the source returns into the same "candidate" shape: source name,
external id, kind, title, year, poster, origin countries, original language, genres, an external
rating and an episode or page count. The search service and the UI only ever see this shape.

## Sources for v1

| Source | Covers | Cost and caveat |
|---|---|---|
| TMDB | movies, TV, web series, Turkish, Korean and Indian dramas, cartoons | Free API key, REST; attribution required; the best single source for non-anime video |
| AniList | anime and manga | Free GraphQL; already used by the current app |
| Open Library | books | Free, no key; good coverage with stable keys |

Optional, later: Google Books for better book metadata, and OMDb purely to enrich IMDB ratings.
IMDB itself has no public API, so TMDB is the pragmatic choice and we should say so plainly.

How the awkward categories map: Turkish, Korean and Indian dramas are all just series filtered by
origin country and language. Cartoons are animation from outside Japan. Web series are series
tagged with a streaming or web platform. AniList already separates anime and manga.

## Search fan-out, caching and limits

- Search runs all enabled sources in parallel, each with a short timeout.
- Partial results are fine: if one source is slow or rate-limited, the others still show.
- Cache each source's responses for a short time, keyed by query and filters, to stay under rate
  limits and make repeat searches instant.
- Keep API keys on the server only; never ship them to the browser.

## Adding a source later

Write one adapter, register it, map its fields into the candidate shape, and decide which kinds it
serves. No changes to search, storage or UI are needed.

## Execution plan hooks

- Define the adapter interface and the candidate shape.
- Implement TMDB, AniList and Open Library adapters with one normalization function each.
- Add a registry so sources can be enabled or disabled.
- Add a small TTL cache and per-source timeout handling.

## Definition of done

A single search call returns normalized, source-tagged results from all three sources, and a new
source can be added without touching the frontend.

## Open questions

- Do we merge duplicate results across sources now, or just label them by source?
- What TTL is right for the cache versus freshness expectations?

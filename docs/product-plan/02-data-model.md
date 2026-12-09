# 02 — Data Model (kind plus attributes)

## The key decision

Do not make Turkish, K-drama, cartoon or web series separate types. That explodes
combinatorially. Use a small set of kinds plus attributes you can combine.

Kinds are the coarse buckets: movie, series, anime, book, manga.

Attributes are the filters: origin country (TR, KR, IN, JP, US), original language, genres
(drama, animation, romance) and platform (netflix, youtube; this is what makes something a web
series).

Then the user's phrases become queries:

| User says | Query idea |
|---|---|
| Turkish drama | kind is series, country is TR, genre is drama |
| K-drama | kind is series, country is KR |
| Indian drama | kind is series, country is IN |
| Cartoon | kind is movie or series, genre is animation, country is not JP |
| Anime | kind is anime |
| Web series | kind is series, platform is streaming or web |
| Book | kind is book |

This keeps filters composable and the schema small.

## Shape of the data

There are three core tables, in plain language:

- Sources: where data came from (TMDB, AniList, Open Library).
- Titles: the shared catalog. One row per title per source, holding the external id and all the
  descriptive metadata (title, year, poster, countries, genres, runtime or episode count).
- User entries: the personal layer. One row per person per title, holding status, progress,
  rating, notes and dates.

The catalog is shared and cacheable. The personal layer is small and cheap.

Auth adds three small tables: users, sessions and email codes. They are separate from the media
model and can be replaced without touching titles or entries.

## Statuses

One vocabulary for every medium: planned, watching, reading, completed, on hold, dropped.
Progress means episodes, chapters or pages depending on the kind of title.

## Dedupe strategy

- Unique per source and external id, so no duplicates within a source.
- Unique per user and title, so one entry per person per title.
- Cross-source duplicates (the same film on TMDB and IMDB) are a later problem, solved with a
  future merge table, not in v1.

## Portability (this unlocks the future)

Use plain, portable SQL. Postgres today, SQLite later, with the same tables and columns. That is
what makes the draw.io-style local-file mode in chunk 08 realistic.

## Execution plan hooks

- Write the schema for users, sessions, email codes, sources, titles and user entries.
- Choose a migration tool and seed the sources table.
- Add indexes for kind and year, and searchable indexes for genres, countries and title.
- Agree the shared candidate shape used by the source adapters in chunk 03.

## Definition of done

One schema can store anime, films, dramas and books, and filter any of them by kind, country and
genre without schema changes.

## Open questions

- Do we need a season and episode sub-model now, or is a flat episode count enough?
- Are books and manga the same kind, or two kinds?

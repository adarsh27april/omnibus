# Product Plan — Chunked High-Level Thought Process

This folder is the thinking layer, not the execution layer. Each numbered chunk is a
self-contained theme you can turn into its own execution plan (scope, tasks, acceptance).
Everything here is deliberately high-level: architecture and ideas only, no code.

## How to use this folder

1. Read chunk 01 for the why and the rules.
2. Pick a chunk, lift its "Execution plan hooks" into your task tracker.
3. Build it, then mark the chunk done in the table below.
4. Do not start a chunk before the chunks it depends on are done.

## Chunks

| # | Chunk | Theme | Phase |
|---|-------|-------|-------|
| 01 | Vision and principles | the why and the rules | — |
| 02 | Data model | kind plus attributes, Postgres | 1 |
| 03 | Source adapters | TMDB, AniList, Books | 1 |
| 04 | Backend and auth | Node API plus accounts | 1 |
| 05 | Frontend | search and list UI | 1 |
| 06 | Seed and import | bring the existing list in | 1 |
| 07 | Growth and Wrapped | why people sign up | 2 |
| 08 | Future local-first | SQLite privacy mode | 4 |

## Dependency flow

01 Vision feeds 02 Data model, which feeds 03 Source adapters, which feeds 04 Backend, which
feeds 05 Frontend. Backend also feeds 06 Seed and import. Frontend feeds 07 Growth and Wrapped.
Data model feeds 08 Future local-first.

## Principles (non-negotiable)

- Search-first: anyone can search and browse without an account; adding requires one.
- Source-agnostic: the UI never knows or cares where a title came from.
- Kind plus attributes, never genre-of-origin types. "Turkish drama" is a filter, not a type.
- One list for everything: anime, film, series, drama and books live together.
- Privacy is a feature: the server is optional in the long run.
- Keep the look: the manga-magazine print aesthetic is the brand.

## Non-goals for v1

- IMDB scraping (no public API); use TMDB instead.
- Social graph, comments and follows.
- Local SQLite mode, mobile apps and real-time sync.
- Cross-source de-duplication and merging.

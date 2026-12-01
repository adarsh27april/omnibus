# 03 — Architecture: Source Adapters

Companion to `docs/product-plan/03-source-adapters.md`. Every source sits behind one interface and
returns the same normalized candidate.

## High-level architecture — adapter layer

```mermaid
flowchart LR
  SS[Search service] --> REG[Adapter registry]
  REG --> T[TMDB adapter]
  REG --> A[AniList adapter]
  REG --> O[Open Library adapter]
  REG --> G[Google Books adapter]
  T --> N[Normalizer]
  A --> N
  O --> N
  G --> N
  N --> SS
  T -. responses .-> C[(Redis TTL cache)]
  A -. responses .-> C
  O -. responses .-> C
```

## Low-level architecture — adapter interface

```mermaid
classDiagram
  class SourceAdapter {
    +string id
    +string kinds
    +search(q string, kinds string) WorkCandidate
    +get(externalId string) WorkCandidate
  }
  class TmdbAdapter
  class AniListAdapter
  class OpenLibraryAdapter
  class Registry {
    +enabled() SourceAdapter[]
    +get(id) SourceAdapter
  }
  SourceAdapter <|.. TmdbAdapter
  SourceAdapter <|.. AniListAdapter
  SourceAdapter <|.. OpenLibraryAdapter
  Registry o-- SourceAdapter
```

## Low-level architecture — fan-out, timeout and cache

```mermaid
sequenceDiagram
  participant S as SearchService
  participant R as Registry
  participant C as Cache
  participant T as TMDB
  participant A as AniList
  participant O as OpenLibrary

  S->>R: enabled adapters
  R-->>S: [tmdb, anilist, openlibrary]
  par parallel, 2s timeout each
    S->>C: get(key)
    C-->>S: miss
    S->>T: search
  and
    S->>A: search
  and
    S->>O: search
  end
  T-->>S: results
  A-->>S: results
  O-->>S: results or timeout
  S->>S: normalize + merge + rank
  S->>C: set(key, results, ttl)
  S-->>S: WorkCandidate[]
```

## Low-level architecture — normalization mapping

```mermaid
flowchart LR
  subgraph TMDB
    t1[id] 
    t2[title]
    t3[original_language]
    t4[origin_country]
  end
  subgraph AniList
    a1[id]
    a2[english→romaji→native]
    a3[countryOfOrigin]
  end
  subgraph OpenLibrary
    o1[key]
    o2[title]
    o3[author]
  end
  t1 --> N[Normalized WorkCandidate<br/>source · external_id · kind · title · year · poster · countries · language · genres · rating]
  a1 --> N
  o1 --> N
```

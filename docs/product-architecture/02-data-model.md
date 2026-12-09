# 02 — Architecture: Data Model

Companion to `docs/product-plan/02-data-model.md`. One small `kind` plus composable attributes,
stored as three core tables.

## High-level architecture — domain aggregates

```mermaid
flowchart LR
  S[Sources<br/>tmdb · anilist · openlibrary] --> W[Titles<br/>shared catalog]
  W --> E[User entries<br/>personal layer]
  U[Users] --> E
```

## High-level architecture — kind plus attributes

```mermaid
flowchart LR
  subgraph Kind
    M[movie]
    SE[series]
    AN[anime]
    BK[book]
    MG[manga]
  end
  subgraph Attributes
    OC[origin country]
    OL[original language]
    G[genres]
    PL[platform]
  end
  Kind --- Attributes
```

## Low-level architecture — entity relationship

```mermaid
erDiagram
  USERS ||--o{ USER_ENTRIES : has
  USERS ||--o{ SESSIONS : owns
  TITLES ||--o{ USER_ENTRIES : "referenced by"
  SOURCES ||--o{ TITLES : provides

  USERS {
    uuid id PK
    text email UK
    timestamptz email_verified_at
    text display_name
    text avatar_url
    timestamptz created_at
  }

  EMAIL_CODES {
    uuid id PK
    text email
    text code_hash
    text purpose
    smallint attempts
    timestamptz expires_at
    timestamptz consumed_at
    timestamptz created_at
  }

  SESSIONS {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz last_used_at
    text user_agent
    text ip
    timestamptz created_at
  }

  SOURCES {
    text id PK
    text name
    text kind
    bool enabled
  }

  TITLES {
    bigint id PK
    text source_id FK
    text external_id
    text kind
    text title
    text original_title
    int year
    text poster_url
    text backdrop_url
    text overview
    text origin_country
    text original_language
    text genres
    int runtime_min
    int episodes
    int total_pages
    numeric rating_external
    numeric popularity
    jsonb raw
    timestamptz created_at
    timestamptz updated_at
  }

  USER_ENTRIES {
    bigint id PK
    uuid user_id FK
    bigint title_id FK
    text status
    int progress
    smallint rating
    text notes
    bool is_favorite
    date started_at
    date finished_at
    timestamptz created_at
    timestamptz updated_at
  }
```

Email codes are keyed by email, not user id, because the account may not exist until the code is
verified. Sessions and email codes are both stored as hashes; the raw token or code exists only in
the cookie or the email.

## Low-level architecture — keys, indexes and enums

```mermaid
flowchart TB
  subgraph Constraints
    c1["TITLES unique(source_id, external_id)"]
    c2["USER_ENTRIES unique(user_id, title_id)"]
    c3["USER_ENTRIES.status in planned/watching/reading/completed/on_hold/dropped"]
    c4["TITLES.kind in movie/series/anime/book/manga"]
    c5["SESSIONS.token_hash unique"]
    c6["EMAIL_CODES single use, expires_at enforced"]
  end
  subgraph Indexes
    i1["TITLES(kind, year)"]
    i2["GIN genres, origin_country"]
    i3["trigram title"]
    i4["USER_ENTRIES(user_id, status)"]
    i5["SESSIONS(user_id, expires_at)"]
    i6["EMAIL_CODES(email, created_at)"]
  end
  Constraints --> Tables[Postgres tables]
  Indexes --> Tables
```

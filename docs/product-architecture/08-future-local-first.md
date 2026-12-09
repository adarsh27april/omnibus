# 08 — Architecture: Future Local-First

Companion to `docs/product-plan/08-future-local-first.md`. Future work: run entirely against a
local SQLite file (draw.io style) so the server is optional and privacy is real.

## High-level architecture — hosted versus local

```mermaid
flowchart TB
  subgraph Hosted
    FE1[Web app] --> API1[API server] --> PG[(Postgres)]
  end
  subgraph Local
    FE2[Web app] --> WA[SQLite WASM] --> FILE[(Local .sqlite file)]
  end
  FILE -. optional encrypted sync .-> API1
```

## Low-level architecture — storage abstraction

```mermaid
classDiagram
  class Repository {
    +listEntries(userId)
    +upsertEntry(entry)
    +searchTitles(query)
    +getWork(id)
  }
  class PostgresRepository
  class SqliteRepository
  Repository <|.. PostgresRepository
  Repository <|.. SqliteRepository
```

## Low-level architecture — local read and write

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Web app
  participant DB as SQLite WASM
  participant F as Local file
  U->>UI: add or edit entry
  UI->>DB: SQL write
  DB->>F: persist
  F-->>DB: ok
  DB-->>UI: updated row
  UI-->>U: confirmed
```

## Low-level architecture — optional encrypted sync

```mermaid
sequenceDiagram
  participant L as Local SQLite
  participant S as Sync service
  participant R as Remote Postgres
  L->>S: push changes (encrypted)
  S->>R: apply
  R-->>S: remote changes
  S-->>L: pull
  L->>L: merge by updated_at
```

## Low-level architecture — export and import

```mermaid
flowchart LR
  A[(SQLite file)] -->|export| B[File download]
  B -->|import| C[(SQLite file)]
  A -. same schema .- D[(Postgres)]
```

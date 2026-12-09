# 06 — Architecture: Seed and Import

Companion to `docs/product-plan/06-seed-and-import.md`. Reuse the existing parsing logic, ported to Node.js, to seed
the database, then expose an idempotent import for new users.

## High-level architecture — ETL and import

```mermaid
flowchart LR
  EXP[MyAnimeList export] --> PY[Node.js parser<br/>ported scripts]
  PY --> SEED[Seed script]
  SEED --> PG[(Postgres<br/>titles + entries)]
  USER[New user] --> IMP[Import endpoint]
  IMP --> MATCH[Matcher]
  MATCH --> ADP[Source adapters]
  MATCH --> PG
```

## Low-level architecture — import sequence

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant I as ImportService
  participant P as Parser
  participant M as Matcher
  participant A as Adapters
  participant D as Postgres

  U->>W: username or export file
  W->>I: POST /import
  I->>P: parse rows
  P-->>I: raw entries
  loop each row
    I->>M: match to a title
    M->>D: lookup source + external_id
    alt found
      D-->>M: title
    else not found
      M->>A: search by title + year
      A-->>M: candidate
      M->>D: insert title
    end
    I->>D: upsert entry (user_id, title_id)
  end
  I-->>W: import summary
```

## Low-level architecture — matching decision

```mermaid
flowchart TD
  R[Import row] --> ID{has external id?}
  ID -- yes --> L[lookup by source + external id]
  ID -- no --> S[search adapters by title + year]
  L --> F{found?}
  S --> F
  F -- yes --> U[upsert entry]
  F -- no --> X[flag for manual review]
```

## Low-level architecture — idempotency

```mermaid
flowchart LR
  IN[Row] --> UP[Upsert titles<br/>unique source+external_id]
  UP --> UE[Upsert entries<br/>unique user+title]
  UE --> OK[No duplicates on re-run]
```

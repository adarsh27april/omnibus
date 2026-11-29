# 00 — Architecture Overview

Companion to `docs/product-plan/00-index.md`. This file shows the whole system at a glance and
the module layout underneath it.

## Stack decision (recorded)

Node.js + NestJS (on the Fastify adapter) + TypeScript for the API, Vite + React + TypeScript for
the web app, Postgres for storage, Redis for short-lived cache, and Node.js TypeScript scripts for
ETL/import. One language across the
whole stack. Rationale: the workload is I/O-bound (external APIs + DB), a single language reduces
normalization bugs, the ecosystem for auth/ORM/validation is mature, and the future local-first mode
is JS/WASM so it stays aligned. The stack uses TypeScript throughout, with zod for runtime
validation and shared types inferred from the schemas.

## High-level architecture

```mermaid
flowchart LR
  U[User browser] --> FE[Web app<br/>Vite + React + TS]
  FE -->|REST/JSON| API[API server<br/>Node.js + NestJS + TS]
  API --> PG[(Postgres)]
  API --> RD[(Redis cache)]
  API --> ADP[Source adapter layer]
  ADP --> TMDB[TMDB API]
  ADP --> AL[AniList API]
  ADP --> OL[Open Library API]
  ADP --> GB[Google Books API]
  ETL[Node.js ETL + import scripts] --> PG
  ETL --> MAL[MyAnimeList export]
```

## Low-level architecture — repo and module layout

```mermaid
flowchart TB
  subgraph web[apps/web]
    R[Router / pages]
    C[Components]
    Q[API client + query cache]
    R --> C
    R --> Q
  end

  subgraph api[apps/api]
    H[HTTP routes]
    MW[Middleware<br/>auth · validation · rate limit]
    SVC[Services<br/>auth · search · entries · works]
    REPO[Repositories]
    AD[Adapters]
    H --> MW --> SVC
    SVC --> REPO
    SVC --> AD
  end

  subgraph shared[packages/shared]
    SCH[Zod schemas + shared types]
  end

  subgraph data[Data]
    DB[(Postgres)]
    CACHE[(Redis)]
  end

  Q -->|HTTP| H
  REPO --> DB
  AD --> CACHE
  SCH -. shared .- web
  SCH -. shared .- api
```

## Low-level architecture — request lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant R as Router
  participant M as Middleware
  participant S as Service
  participant P as Repository
  participant D as Postgres

  C->>R: HTTP request
  R->>M: auth + schema validation
  M->>S: authorized, typed input
  S->>P: data access
  P->>D: SQL
  D-->>P: rows
  P-->>S: domain entities
  S-->>R: result
  R-->>C: JSON response
```

# 04 — Architecture: Backend and Auth

Companion to `docs/product-plan/04-backend-and-auth.md`. A small API with four responsibilities:
auth, search, entries, works.

## High-level architecture — API components

```mermaid
flowchart TB
  C[Client] --> GW[NestJS HTTP layer<br/>Fastify adapter]
  GW --> AUTH[Auth module]
  GW --> SEARCH[Search module]
  GW --> ENT[Entries module]
  GW --> WORKS[Works module]
  GW --> IMP[Imports module]
  GW --> WRAP[Wrapped module]
  AUTH --> DB[(Postgres)]
  ENT --> DB
  WORKS --> DB
  IMP --> DB
  WRAP --> DB
  SEARCH --> CACHE[(Redis)]
  SEARCH --> ADP[Adapter layer]
  ADP --> EXT[External sources]
```

## Low-level architecture — endpoint map

```mermaid
flowchart LR
  subgraph Public
    p1["POST /auth/email/request"]
    p2["POST /auth/email/verify"]
    p3["GET /search"]
    p4["GET /works/:id"]
  end
  subgraph Authenticated
    a1["GET /auth/me"]
    a2["POST /auth/logout"]
    a3["GET /entries"]
    a4["POST /entries"]
    a5["PATCH /entries/:id"]
    a6["DELETE /entries/:id"]
  end
```

## Low-level architecture — NestJS request pipeline

```mermaid
flowchart LR
  REQ[Request] --> MW[Fastify adapter]
  MW --> RL[Rate-limit guard]
  RL --> SG[Session guard]
  SG --> ZP[Zod pipe]
  ZP --> CTRL[Controller]
  CTRL --> SVC[Service]
  SVC --> REPO[Repository]
  REPO --> DB[(Postgres)]
  SVC -. error .-> EF[Exception filter<br/>problem+json]
```

## Low-level architecture — module layout

```mermaid
flowchart TB
  subgraph API[apps/api]
    AM[AppModule] --> AUTH[AuthModule]
    AM --> USERS[UsersModule]
    AM --> WORKS[WorksModule]
    AM --> SEARCH[SearchModule]
    AM --> ENT[EntriesModule]
    AM --> IMP[ImportsModule]
    AM --> WRAP[WrappedModule]
    AM --> HEALTH[HealthModule]
    SEARCH --> ADPM[AdapterModule]
  end

  ADPM --> TMDB[TMDB]
  ADPM --> AL[AniList]
  ADPM --> OL[Open Library]

  COMMON["common/<br/>guards · pipes · filters · interceptors"] -.-> AM
  SVC2["Services"] --> REPO2["Repositories"] --> PG[(Postgres)]
  SEARCH -. uses .-> SVC2
  AUTH -. uses .-> SVC2
  ENT -. uses .-> SVC2
```

NestJS owns the HTTP layer and the dependency graph; Fastify does the actual serving. The worker is
deliberately outside this tree: it imports the same services and repositories but has no HTTP
module. Rationale and trade-offs are recorded in ADR-025.

## Low-level architecture — passwordless email sign-in

```mermaid
sequenceDiagram
  participant U as User
  participant C as Client
  participant A as AuthService
  participant D as Postgres
  participant M as Email provider

  U->>C: enter email
  C->>A: POST /auth/email/request
  A->>A: generate 6-digit code, hash it
  A->>D: store code (email, hash, expiry, attempts)
  A->>M: send code
  M-->>U: email with code
  U->>C: enter code
  C->>A: POST /auth/email/verify
  A->>D: load code, check hash, expiry, attempts
  alt valid
    A->>D: mark consumed, find or create user
    A->>D: create session (token hash)
    A-->>C: Set-Cookie sid (httpOnly)
  else invalid or expired
    A-->>C: 400 invalid code
  end
```

Requests and verifies are rate limited per email and per IP, with a resend cooldown, so the code
flow cannot be used to spam an inbox or brute-force an account.

## Low-level architecture — entry write with identity

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Middleware
  participant E as EntriesService
  participant D as Postgres
  C->>M: POST /entries + session
  M->>M: resolve user from session
  M->>E: userId + payload
  E->>E: validate rating/progress/notes
  E->>D: upsert work
  E->>D: upsert entry (user_id, work_id)
  D-->>E: saved
  E-->>C: entry
```

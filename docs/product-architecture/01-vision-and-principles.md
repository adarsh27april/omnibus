# 01 — Architecture: Vision and Principles

Companion to `docs/product-plan/01-vision-and-principles.md`. The architecture keeps search open to
everyone and gates only writes, so the diagrams focus on where data lives at each step.

## High-level architecture — the open-search, sign-in-to-add journey

```mermaid
flowchart TD
  A[Anonymous visitor] -->|search · browse| API[API server]
  API -->|public read| A
  A -->|tap Add| G[Email code sign-in]
  G -->|session| API
  API -->|write entry| DB[(Postgres<br/>accounts + entries)]
  DB --> W[Wrapped + stats]
  W -->|share image| OUT[Social / link]
  OUT -->|new visitor| A
```

## Low-level architecture — user journey state machine

```mermaid
stateDiagram-v2
  [*] --> Anonymous
  Anonymous --> Anonymous: search / browse
  Anonymous --> Authenticating: tap Add
  Authenticating --> Authenticated: enter email + code
  Authenticating --> Anonymous: cancel
  Authenticated --> Authenticated: add / edit / log progress
  Authenticated --> Importing: import existing list
  Importing --> Authenticated: reconcile + done
  Authenticated --> [*]: log out
```

## Low-level architecture — data ownership by stage

```mermaid
flowchart LR
  subgraph Browser
    S[Session token]
  end
  subgraph Server
    A[(accounts)]
    E[(user entries)]
    W[(titles catalog)]
  end
  S --> A
  A --> E
  E --> W
```

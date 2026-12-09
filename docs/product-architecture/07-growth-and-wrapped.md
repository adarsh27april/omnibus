# 07 — Architecture: Growth and Wrapped

Companion to `docs/product-plan/07-growth-and-wrapped.md`. Wrapped is computed from the database
for any user and any mix of media, and is the main shareable growth loop.

## High-level architecture — stats and share

```mermaid
flowchart LR
  DB[(Postgres<br/>entries + titles)] --> STATS[Stats aggregator]
  STATS --> WR[Wrapped generator]
  WR --> IMG[Share image renderer]
  IMG --> SHARE[Share card + link]
  EV[Funnel events] --> AN[Analytics]
```

## Low-level architecture — aggregation pipeline

```mermaid
flowchart TD
  E[user entries] --> G[group by kind]
  G --> T[time or pages totals]
  G --> GR[top genres]
  G --> Y[year by year]
  G --> F[favourites]
  T --> P[panel data]
  GR --> P
  Y --> P
  F --> P
  P --> R[render Wrapped]
```

## Low-level architecture — signup funnel events

```mermaid
flowchart LR
  V[visit] --> S[search] --> G[add → sign-in gate] --> SU[sign up / log in] --> A[entry saved] --> IM[import] --> W[view Wrapped] --> SH[share]
```

## Low-level architecture — share pipeline

```mermaid
sequenceDiagram
  participant U as User
  participant W as Wrapped page
  participant S as Stats service
  participant I as Image renderer
  participant C as CDN / storage
  U->>W: open Wrapped
  W->>S: GET /wrapped
  S-->>W: panel data
  U->>W: Save / Share
  W->>I: render image
  I->>C: store image
  C-->>W: public URL
  W-->>U: share card + link
```

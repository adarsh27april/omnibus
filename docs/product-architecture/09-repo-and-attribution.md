# 09 — Architecture: Repo and Attribution

Companion to `docs/product-plan/09-repo-and-attribution.md`. The rewrite lives in a fork of the
friend's repo, has explicit written permission from the owner, and credits the origin.

## High-level architecture — fork lineage and layout

```mermaid
flowchart LR
  F[Friend's repo<br/>origin] -->|fork| M[My fork<br/>omnibus]
  M -->|tag v1-original| T[Starting point]
  M -->|rewrite| N[apps/web · apps/api<br/>docs · design · infra]
  M -. forked-from link .-> F
```

## Low-level architecture — fork workflow

```mermaid
sequenceDiagram
  participant Me as Me
  participant GH as GitHub
  participant F as Friend's repo

  Me->>F: check LICENSE (none found)
  Me->>Me: obtain written permission from friend
  Me->>Me: store permission durably and privately
  Me->>GH: fork
  GH-->>Me: fork (visibility follows parent)
  Me->>GH: rename fork
  Me->>GH: tag v1-original
  Me->>Me: rewrite in apps/
  Me->>GH: push rewrite
```

## Low-level architecture — repo layout

```mermaid
flowchart TB
  ROOT[omnibus/] --> APPS[apps/]
  ROOT --> DOCS[docs/]
  ROOT --> INFRA[infra/]
  ROOT --> ROOTF["package.json · README · .env.example · optional LICENSE"]
  APPS --> WEB["web/ — Vite + React"]
  APPS --> API["api/ — Node + NestJS"]
  API --> SH["src/shared — Zod schemas + types"]
  API --> AD["src/adapters — TMDB · AniList · Open Library"]
  API --> DB["db/ — migrations + seed"]
  API --> SCR["scripts/ — operator CLIs"]
  DOCS --> PP[product-plan/]
  DOCS --> PA[product-architecture/]
```

## Low-level architecture — attribution artifacts

```mermaid
flowchart LR
  A[GitHub fork link] --> C[Visible provenance]
  B[README Origin section] --> C
  D[Recorded written permission] --> C[Visible provenance]
  E[NOTICE / credits for assets] --> C
  G[New-code LICENSE, if chosen] --> C
```

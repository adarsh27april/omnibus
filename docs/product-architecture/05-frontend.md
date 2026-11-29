# 05 — Architecture: Frontend

Companion to `docs/product-plan/05-frontend.md`. Four screens, one shared aesthetic, and a sign-in
gate on the add action. Nothing is stored in the browser beyond the session.

## High-level architecture — web app

```mermaid
flowchart TB
  APP[Vite + React + TS app] --> RT[Router]
  RT --> PAGES[Pages<br/>search · list · detail · wrapped]
  PAGES --> COMP[Components]
  PAGES --> Q[Query cache]
  PAGES --> GATE[Auth gate / sign-in prompt]
  GATE --> CLIENT
  Q --> CLIENT[API client]
  CLIENT --> SRV[Backend API]
  COMP --> TOKENS[CSS design tokens<br/>newsprint · magenta · cyan]
```

## Low-level architecture — component tree

```mermaid
flowchart TB
  Layout --> TopBar
  Layout --> PageBody
  TopBar --> Logo
  TopBar --> SearchBox
  TopBar --> Nav
  PageBody --> SearchPage
  PageBody --> ListPage
  PageBody --> WrappedPage
  SearchPage --> ResultList
  ResultList --> ResultRow
  ResultRow --> AddButton
  AddButton --> SignInPrompt
  ListPage --> Tabs
  ListPage --> Filters
  ListPage --> PosterGrid
  PosterGrid --> PosterCard
  PageBody --> DetailDrawer
  DetailDrawer --> ProgressControls
  DetailDrawer --> RatingInput
  DetailDrawer --> NotesBox
```

## Low-level architecture — route map

```mermaid
flowchart LR
  root["/"] --> search["/search?q="]
  root --> list["/list"]
  root --> detail["/list/:id"]
  root --> wrapped["/wrapped"]
  root --> profile["/profile"]
  list --> tabs["?status=watching&kind=series&country=KR"]
```

## Low-level architecture — add requires sign-in

```mermaid
sequenceDiagram
  participant U as User
  participant UI as SearchPage
  participant API as Backend API
  participant DB as Postgres
  participant M as Email provider

  U->>UI: type query
  UI->>API: GET /search (public)
  API-->>UI: candidates
  U->>UI: tap Add
  UI->>UI: redirect to /login?next=...
  U->>UI: enter email
  UI->>API: POST /auth/email/request
  API->>M: send 6-digit code
  M-->>U: email with code
  U->>UI: enter code
  UI->>API: POST /auth/email/verify
  API-->>UI: Set-Cookie sid
  UI->>API: POST /entries + session
  API->>DB: insert entry
  DB-->>API: saved
  API-->>UI: entry
  UI-->>U: added
```

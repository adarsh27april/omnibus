# 09 — Repo and Attribution

## Why this chunk exists

The original repository belongs to a friend. Before writing any code we need a home for the
rewrite that keeps lineage and respects the original author. This chunk records the fork decision,
the license check, and the agreed folder layout.

## The situation

- The original repo is owned by a friend, not by us.
- The rewrite replaces the application but reuses ideas and possibly assets (design, seed data).
- We want visible provenance, not a silent copy.

## Decision: fork, don't copy

Fork the friend's repository. A fork is the correct GitHub tool for building on someone else's
work, and it keeps a permanent "forked from" link. A brand-new repo is only appropriate if the
rewrite must be private while the parent is public (public forks cannot be made private), or if the
friend prefers not to have a fork at all.

## License and permission (resolved)

Status: resolved. The original repo has no license file. The friend gave explicit written
permission to fork and rewrite. No license is inherited; the fork relies on that permission plus
attribution.

- Keep the written permission somewhere durable and private (not in a public repo if it contains
  personal correspondence).
- Do not relicense the friend's original code. The permission covers the rewrite, not a change of
  ownership.
- If the fork is published, add its own LICENSE for the new code and state clearly what is derived.
- Private parent: the fork inherits private visibility.

This is general practice, not legal advice.

## Fork mechanics

- Fork the repo into your account (or an organization if you want the badge without personal
  clutter).
- Rename the fork to the product name; the parent link stays.
- Tag the starting point before rewriting (for example v1-original) so the original state is
  recoverable.
- Keep the rewrite on the default branch; the parent and history preserve the original.

## Agreed folder layout

- apps/web: Vite + React frontend.
- apps/api: Node + NestJS backend. It also owns everything the backend needs:
  - apps/api/src/shared: Zod schemas, constants and the types inferred from them.
  - apps/api/src/adapters: TMDB, AniList and Open Library adapters.
  - apps/api/db: migrations and seeds.
  - apps/api/scripts: operator CLIs (migrate, seed, Postman generation, backfills).
- docs: product-plan and product-architecture.
- infra: docker-compose for local Postgres (Redis is deferred, ADR-029).
- root files: package.json with workspaces, README, .env.example, and a LICENSE for the new code if
  one is chosen.

The web app has no shared package: it keeps a type-only copy of the API shapes in
`apps/web/src/contract.ts` and talks to the API over HTTP only.

## Attribution checklist

- No LICENSE is inherited; record the written permission and credit the author in the README.
- README Origin section linking the original repo and naming the author.
- Rely on the GitHub fork link for automatic provenance.
- State the licensing of the new code explicitly.
- If assets are reused (design, data), credit them too.

## Execution plan hooks

- License confirmed: written permission from the friend (done).
- Fork the repository and rename it (done — `adarsh27april/omnibus`, forked from
  `Architkumar13/myanimelist`).
- Tag v1-original (done, at the original commit `6395dcc`).
- Add the README Origin section and record the written permission (done in the README; the
  correspondence stays private).
- Scaffold the agreed folders when the build starts (done).

## Definition of done

A fork exists with the written permission recorded, a README that credits the original, a
v1-original tag, and the agreed folder layout ready for the rewrite.

## Open questions

- Is the friend's repo public or private, and does that change fork visibility?
- Does the friend want to be credited by name or handle?
- What license should the new code carry, given none is inherited?

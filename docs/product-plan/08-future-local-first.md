# 08 — Future: Local-First and Privacy Mode

This chunk is future work. It is documented now so the earlier chunks make the right choices, but
nothing here is built in v1.

## The vision

The product can run entirely against a local file, the way draw.io edits a file on your own disk.
The user points the app at a SQLite file, every read and write goes to that file, and nothing is
stored on the server. The server becomes optional and, when used, only for opt-in sync.

## Why it matters

Privacy becomes a genuine differentiator and a marketing story: "your data never leaves your
machine unless you choose to sync". It also makes the app usable offline.

## How it would work, conceptually

- The browser runs SQLite in WebAssembly and persists it either to the browser's private file
  system or to a user-chosen file on disk through the file system access API.
- The schema is the same portable schema from chunk 02, so the same data can move between the
  hosted database and a local file without conversion.
- Export and import are just copying that file. There is no proprietary format.
- Optional sync is a separate, opt-in service that merges changes, ideally end-to-end encrypted so
  the server cannot read the content.

## What earlier chunks must do to keep this possible

- Keep the schema plain and portable; avoid Postgres-only features in the core tables.
- Keep all data access behind a small repository layer so the storage backend can be swapped.
- Never couple business logic to a specific database engine.
- Treat the hosted database as one possible backend, not the only one.

## Other future items parked here

- More sources: Google Books, OMDb ratings, comic and manga databases.
- Cross-source de-duplication and merging of the same title from different sources.
- Social features: follows, public lists, comments and shared lists.
- Mobile apps and real-time sync.

## Execution plan hooks

- Confirm the schema and repository layer are storage-agnostic before building local mode.
- Prototype reading and writing a SQLite file in the browser.
- Design the export and import file flow.
- Decide whether sync is out of scope permanently or a paid, encrypted option.

## Definition of done

A user can open the app against a local SQLite file, add and edit entries, and the file stays the
only copy of their data.

## Open questions

- Is local-first a product mode, or a power-user export feature?
- If we add sync, is it free, paid, or self-hosted?

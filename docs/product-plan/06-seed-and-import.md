# 06 — Seed and Import

## The idea

A new account with an empty list is boring. The fastest path to value is to bring an existing
list in. We already have the machinery to read a MyAnimeList export, so the first import is
almost free.

## Two jobs

Seed: load the existing personal anime collection into the new database so the site has real data
from day one. Port the current export-reading logic to Node.js scripts and write into the titles
and user entries tables instead of the static JavaScript files.

Import: let any new user bring their list from a service. Start with MyAnimeList, then Goodreads,
then Letterboxd.

## How import should feel

The user picks a source, provides their public username or an export file, sees a short summary of
what was found (how many titles, which statuses), confirms, and the list appears. It should be
idempotent: running it twice must not create duplicates.

## Matching imported titles to the catalog

Each imported row needs to become a title plus an entry. Match on source and external id where the
import gives us ids. Where it only gives a title, search the adapters, take the best match, and
let the user fix mismatches later. Store the import provenance so a re-import can reconcile.

## Execution plan hooks

- Write a seeding script that reads the existing export and inserts titles plus one user's entries.
- Define an import format per source and a mapping into titles and entries.
- Make imports idempotent with upserts keyed by source, external id, user and title.
- Add an import summary screen and a review step for ambiguous matches.

## Definition of done

The existing collection appears in the database with correct statuses and progress, and a new user
can import a MyAnimeList list without duplicates.

## Open questions

- How much manual match-fixing do we allow in v1 versus later?
- Do we keep the static site working in parallel while the database fills up?

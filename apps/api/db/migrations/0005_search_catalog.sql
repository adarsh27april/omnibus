-- Omnibus — search catalog write-through (phase 1 of docs/plans/search-catalog.md)
-- Source of truth: docs/product-specs/db/schema.sql
-- Adds the freshness columns and the query ledger. The runner wraps this in a transaction,
-- so there is no BEGIN/COMMIT here.

ALTER TABLE titles
  ADD COLUMN fetched_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX titles_last_seen_idx ON titles (last_seen_at DESC);
CREATE INDEX titles_original_title_trgm_idx
  ON titles USING gin (original_title gin_trgm_ops);

CREATE TABLE search_queries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  query_key text NOT NULL UNIQUE,
  q text NOT NULL,
  filters jsonb NOT NULL,
  result_count integer NOT NULL,
  sources jsonb NOT NULL,
  fetched_at timestamptz NOT NULL,
  fetch_count integer NOT NULL DEFAULT 1
);

CREATE INDEX search_queries_fetched_at_idx ON search_queries (fetched_at);

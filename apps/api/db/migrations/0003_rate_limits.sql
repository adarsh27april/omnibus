-- Omnibus — Postgres fixed-window rate limits (ADR-029)
-- Source of truth: docs/product-specs/db/schema.sql
-- Kept in sync with that file. The runner wraps this in a transaction, so there is
-- no BEGIN/COMMIT here.

CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX rate_limits_window_start_idx ON rate_limits (window_start);

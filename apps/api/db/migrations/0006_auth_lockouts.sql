-- Omnibus — two-hour sign-in lockout (ADR-035)
-- Source of truth: docs/product-specs/db/schema.sql
-- A row exists only while an address is locked; expired rows are deleted on the next
-- check. The runner wraps this in a transaction, so there is no BEGIN/COMMIT here.

CREATE TABLE auth_lockouts (
  email text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'too_many_attempts'
    CHECK (reason IN ('too_many_attempts')),
  locked_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_lockouts_locked_until_idx ON auth_lockouts (locked_until);

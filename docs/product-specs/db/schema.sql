-- Omnibus — Postgres 15+ schema (v1)
-- Authoritative DDL. Portable mapping: docs/product-specs/02-database-schema.md
-- updated_at is app-managed; no triggers, so the SQLite port stays simple.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

BEGIN;

-- ---------------------------------------------------------------------------
-- Auth
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_verified_at timestamptz,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_lower_uk ON users (lower(email));

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE email_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  purpose text NOT NULL DEFAULT 'signin' CHECK (purpose IN ('signin')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX email_codes_email_idx ON email_codes (lower(email), created_at DESC);
CREATE INDEX email_codes_expires_idx ON email_codes (expires_at);

-- Fixed-window rate limits, keyed by the limit key and an epoch-aligned window start.
-- One atomic upsert per hit; rows older than a day are deleted opportunistically.
CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX rate_limits_window_start_idx ON rate_limits (window_start);

-- Hard sign-in lockout after five wrong codes (ADR-035). Keyed by the lowercased email.
-- A row is deleted as soon as it expires; fixed windows cannot express "two hours from
-- the last failure", so this is a timestamp rather than a counter.
CREATE TABLE auth_lockouts (
  email text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'too_many_attempts'
    CHECK (reason IN ('too_many_attempts')),
  locked_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_lockouts_locked_until_idx ON auth_lockouts (locked_until);

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

CREATE TABLE sources (
  id text PRIMARY KEY,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE source_kinds (
  source_id text NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('movie', 'series', 'anime', 'book', 'manga')),
  PRIMARY KEY (source_id, kind)
);

CREATE TABLE titles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id text NOT NULL REFERENCES sources(id),
  external_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('movie', 'series', 'anime', 'book', 'manga')),
  title text NOT NULL,
  original_title text,
  year integer,
  poster_url text,
  backdrop_url text,
  overview text,
  original_language text,
  runtime_min integer,
  episodes integer,
  total_pages integer,
  rating_external numeric(3, 1),
  popularity numeric,
  raw jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);

CREATE INDEX titles_kind_year_idx ON titles (kind, year);
CREATE INDEX titles_popularity_idx ON titles (popularity DESC);
CREATE INDEX titles_title_trgm_idx ON titles USING gin (title gin_trgm_ops);
CREATE INDEX titles_last_seen_idx ON titles (last_seen_at DESC);
CREATE INDEX titles_original_title_trgm_idx ON titles USING gin (original_title gin_trgm_ops);

CREATE TABLE title_genres (
  title_id bigint NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  genre text NOT NULL,
  PRIMARY KEY (title_id, genre)
);

CREATE INDEX title_genres_genre_idx ON title_genres (genre);

CREATE TABLE title_countries (
  title_id bigint NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  country text NOT NULL,
  PRIMARY KEY (title_id, country)
);

CREATE INDEX title_countries_country_idx ON title_countries (country);

CREATE TABLE title_platforms (
  title_id bigint NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  platform text NOT NULL,
  PRIMARY KEY (title_id, platform)
);

CREATE INDEX title_platforms_platform_idx ON title_platforms (platform);

-- Did we already ask upstream this query? Separate from `titles`: it is a ledger, not catalog.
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

-- ---------------------------------------------------------------------------
-- Personal layer
-- ---------------------------------------------------------------------------

CREATE TABLE user_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_id bigint NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('planned', 'watching', 'reading', 'completed', 'on_hold', 'dropped')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
  rating smallint CHECK (rating BETWEEN 1 AND 10),
  notes text,
  is_favorite boolean NOT NULL DEFAULT false,
  started_at date,
  finished_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, title_id)
);

CREATE INDEX user_entries_user_status_idx ON user_entries (user_id, status);
CREATE INDEX user_entries_title_idx ON user_entries (title_id);
CREATE INDEX user_entries_user_updated_idx ON user_entries (user_id, updated_at DESC);

-- ---------------------------------------------------------------------------
-- Import jobs (phase 2, but the schema is reserved now)
-- ---------------------------------------------------------------------------

CREATE TABLE imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('mal', 'goodreads', 'letterboxd')),
  status text NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  total_rows integer NOT NULL DEFAULT 0,
  matched_rows integer NOT NULL DEFAULT 0,
  unmatched_rows integer NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX imports_user_idx ON imports (user_id, created_at DESC);

CREATE TABLE import_rows (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_id uuid NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
  external_id text,
  title text,
  year integer,
  status text,
  progress integer,
  rating smallint,
  matched_title_id bigint REFERENCES titles(id) ON DELETE SET NULL,
  match_confidence numeric(3, 2),
  error text
);

CREATE INDEX import_rows_import_idx ON import_rows (import_id);
CREATE INDEX import_rows_title_idx ON import_rows (matched_title_id);

COMMIT;

-- Omnibus — rename the catalog from works to titles (ADR-030)
-- Source of truth: docs/product-specs/db/schema.sql
-- Rename-only migration: every row, index and reference is preserved.
-- Kept in sync with schema.sql. The runner wraps this in a transaction, so there is
-- no BEGIN/COMMIT here.

-- Tables ---------------------------------------------------------------------
ALTER TABLE works RENAME TO titles;
ALTER TABLE work_genres RENAME TO title_genres;
ALTER TABLE work_countries RENAME TO title_countries;
ALTER TABLE work_platforms RENAME TO title_platforms;

-- Columns --------------------------------------------------------------------
ALTER TABLE title_genres RENAME COLUMN work_id TO title_id;
ALTER TABLE title_countries RENAME COLUMN work_id TO title_id;
ALTER TABLE title_platforms RENAME COLUMN work_id TO title_id;
ALTER TABLE user_entries RENAME COLUMN work_id TO title_id;
ALTER TABLE import_rows RENAME COLUMN matched_work_id TO matched_title_id;

-- Constraints -----------------------------------------------------------------
ALTER TABLE titles RENAME CONSTRAINT works_pkey TO titles_pkey;
ALTER TABLE titles RENAME CONSTRAINT works_source_id_external_id_key TO titles_source_id_external_id_key;
ALTER TABLE titles RENAME CONSTRAINT works_source_id_fkey TO titles_source_id_fkey;
ALTER TABLE titles RENAME CONSTRAINT works_kind_check TO titles_kind_check;

ALTER TABLE title_genres RENAME CONSTRAINT work_genres_pkey TO title_genres_pkey;
ALTER TABLE title_genres RENAME CONSTRAINT work_genres_work_id_fkey TO title_genres_title_id_fkey;

ALTER TABLE title_countries RENAME CONSTRAINT work_countries_pkey TO title_countries_pkey;
ALTER TABLE title_countries RENAME CONSTRAINT work_countries_work_id_fkey TO title_countries_title_id_fkey;

ALTER TABLE title_platforms RENAME CONSTRAINT work_platforms_pkey TO title_platforms_pkey;
ALTER TABLE title_platforms RENAME CONSTRAINT work_platforms_work_id_fkey TO title_platforms_title_id_fkey;

ALTER TABLE user_entries RENAME CONSTRAINT user_entries_user_id_work_id_key TO user_entries_user_id_title_id_key;
ALTER TABLE user_entries RENAME CONSTRAINT user_entries_work_id_fkey TO user_entries_title_id_fkey;

ALTER TABLE import_rows RENAME CONSTRAINT import_rows_matched_work_id_fkey TO import_rows_matched_title_id_fkey;

-- Indexes ---------------------------------------------------------------------
ALTER INDEX works_kind_year_idx RENAME TO titles_kind_year_idx;
ALTER INDEX works_popularity_idx RENAME TO titles_popularity_idx;
ALTER INDEX works_title_trgm_idx RENAME TO titles_title_trgm_idx;

ALTER INDEX work_genres_genre_idx RENAME TO title_genres_genre_idx;
ALTER INDEX work_countries_country_idx RENAME TO title_countries_country_idx;
ALTER INDEX work_platforms_platform_idx RENAME TO title_platforms_platform_idx;

ALTER INDEX user_entries_work_idx RENAME TO user_entries_title_idx;
ALTER INDEX import_rows_work_idx RENAME TO import_rows_title_idx;

-- Identity sequence -----------------------------------------------------------
ALTER SEQUENCE works_id_seq RENAME TO titles_id_seq;

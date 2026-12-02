-- Source registry seed. Safe to re-run.

INSERT INTO sources (id, name, enabled) VALUES
  ('tmdb', 'TMDB', true),
  ('anilist', 'AniList', true),
  ('openlibrary', 'Open Library', true),
  ('googlebooks', 'Google Books', false)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    enabled = EXCLUDED.enabled;

INSERT INTO source_kinds (source_id, kind) VALUES
  ('tmdb', 'movie'),
  ('tmdb', 'series'),
  ('anilist', 'anime'),
  ('anilist', 'manga'),
  ('openlibrary', 'book'),
  ('googlebooks', 'book')
ON CONFLICT DO NOTHING;

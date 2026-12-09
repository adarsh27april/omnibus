import { Injectable } from "@nestjs/common";
import type { Title, TitleCandidate, TitleKind } from "../../shared";
import { DbService } from "../db/db.service";

export interface TitleRow {
  id: string;
  source_id: string;
  external_id: string;
  kind: TitleKind;
  title: string;
  original_title: string | null;
  year: number | null;
  poster_url: string | null;
  backdrop_url: string | null;
  overview: string | null;
  original_language: string | null;
  runtime_min: number | null;
  episodes: number | null;
  total_pages: number | null;
  rating_external: string | null;
  popularity: string | null;
  updated_at: Date;
  genres: string[] | null;
  countries: string[] | null;
  platforms: string[] | null;
}

export const TITLE_COLUMNS = `
  w.id,
  w.source_id,
  w.external_id,
  w.kind,
  w.title,
  w.original_title,
  w.year,
  w.poster_url,
  w.backdrop_url,
  w.overview,
  w.original_language,
  w.runtime_min,
  w.episodes,
  w.total_pages,
  w.rating_external,
  w.popularity,
  w.updated_at,
  (SELECT coalesce(json_agg(g.genre ORDER BY g.genre), '[]'::json)
     FROM title_genres g WHERE g.title_id = w.id) AS genres,
  (SELECT coalesce(json_agg(c.country ORDER BY c.country), '[]'::json)
     FROM title_countries c WHERE c.title_id = w.id) AS countries,
  (SELECT coalesce(json_agg(p.platform ORDER BY p.platform), '[]'::json)
     FROM title_platforms p WHERE p.title_id = w.id) AS platforms
`;

function numeric(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toTitle(row: TitleRow): Title {
  return {
    id: String(row.id),
    source: row.source_id,
    externalId: row.external_id,
    kind: row.kind,
    title: row.title,
    originalTitle: row.original_title,
    year: row.year,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    overview: row.overview,
    originalLanguage: row.original_language,
    countries: row.countries ?? [],
    genres: row.genres ?? [],
    platforms: row.platforms ?? [],
    runtimeMinutes: row.runtime_min,
    episodes: row.episodes,
    totalPages: row.total_pages,
    externalRating: numeric(row.rating_external),
    popularity: numeric(row.popularity),
    updatedAt: row.updated_at.toISOString(),
  };
}

@Injectable()
export class TitlesRepository {
  constructor(private readonly db: DbService) {}

  async findById(titleId: string): Promise<Title | null> {
    if (!this.db.configured) return null;

    const rows = await this.db.query<TitleRow>(
      `SELECT ${TITLE_COLUMNS} FROM titles w WHERE w.id = $1`,
      [titleId],
    );
    const row = rows[0];
    return row ? toTitle(row) : null;
  }

  /**
   * Persists every candidate a live fetch returned in one batch: title rows, facets and
   * freshness in one transaction. Returns the stored ids keyed by `source:externalId`.
   *
   * This is write-through, not caching: a row stays after the search response is gone.
   */
  async upsertMany(candidates: readonly TitleCandidate[]): Promise<Map<string, string>> {
    const stored = new Map<string, string>();
    if (!this.db.configured || candidates.length === 0) return stored;

    // A batch insert cannot touch the same row twice, so keep the last candidate per key.
    const unique = new Map<string, TitleCandidate>();
    for (const candidate of candidates) {
      unique.set(`${candidate.source}:${candidate.externalId}`, candidate);
    }
    const rowsToWrite = [...unique.values()];

    await this.db.transaction(async (query) => {
      const rows = await query<{ id: string; source_id: string; external_id: string }>(
        `INSERT INTO titles
           (source_id, external_id, kind, title, original_title, year, poster_url,
            overview, original_language, runtime_min, episodes, total_pages,
            rating_external, popularity)
         SELECT source_id, external_id, kind, title, original_title, year, poster_url,
                overview, original_language, runtime_min, episodes, total_pages,
                rating_external, popularity
           FROM unnest(
             $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[],
             $7::text[], $8::text[], $9::text[], $10::int[], $11::int[], $12::int[],
             $13::numeric[], $14::numeric[]
           ) AS t(source_id, external_id, kind, title, original_title, year, poster_url,
                  overview, original_language, runtime_min, episodes, total_pages,
                  rating_external, popularity)
         ON CONFLICT (source_id, external_id) DO UPDATE SET
           kind = excluded.kind,
           title = excluded.title,
           original_title = excluded.original_title,
           year = excluded.year,
           poster_url = excluded.poster_url,
           overview = excluded.overview,
           original_language = excluded.original_language,
           runtime_min = excluded.runtime_min,
           episodes = excluded.episodes,
           total_pages = excluded.total_pages,
           rating_external = excluded.rating_external,
           popularity = excluded.popularity,
           fetched_at = now(),
           last_seen_at = now(),
           updated_at = now()
         RETURNING id, source_id, external_id`,
        [
          rowsToWrite.map((candidate) => candidate.source),
          rowsToWrite.map((candidate) => candidate.externalId),
          rowsToWrite.map((candidate) => candidate.kind),
          rowsToWrite.map((candidate) => candidate.title),
          rowsToWrite.map((candidate) => candidate.originalTitle ?? null),
          rowsToWrite.map((candidate) => candidate.year ?? null),
          rowsToWrite.map((candidate) => candidate.posterUrl ?? null),
          rowsToWrite.map((candidate) => candidate.overview ?? null),
          rowsToWrite.map((candidate) => candidate.originalLanguage ?? null),
          rowsToWrite.map((candidate) => candidate.runtimeMinutes ?? null),
          rowsToWrite.map((candidate) => candidate.episodes ?? null),
          rowsToWrite.map((candidate) => candidate.totalPages ?? null),
          rowsToWrite.map((candidate) => candidate.externalRating ?? null),
          rowsToWrite.map((candidate) => candidate.popularity ?? null),
        ],
      );

      for (const row of rows) {
        stored.set(`${row.source_id}:${row.external_id}`, String(row.id));
      }

      const ids = rows.map((row) => String(row.id));
      if (ids.length === 0) return;

      // Upstream is the source of truth for facets, so replace rather than merge.
      await query(`DELETE FROM title_genres WHERE title_id = ANY($1::bigint[])`, [ids]);
      await query(`DELETE FROM title_countries WHERE title_id = ANY($1::bigint[])`, [ids]);
      await query(`DELETE FROM title_platforms WHERE title_id = ANY($1::bigint[])`, [ids]);

      const facetValues = (
        field: "genres" | "countries" | "platforms",
      ): { ids: string[]; values: string[] } => {
        const facetIds: string[] = [];
        const values: string[] = [];
        for (const candidate of rowsToWrite) {
          const id = stored.get(`${candidate.source}:${candidate.externalId}`);
          if (!id) continue;
          for (const value of candidate[field]) {
            facetIds.push(id);
            values.push(value);
          }
        }
        return { ids: facetIds, values };
      };

      for (const [table, column, field] of [
        ["title_genres", "genre", "genres"],
        ["title_countries", "country", "countries"],
        ["title_platforms", "platform", "platforms"],
      ] as const) {
        const facets = facetValues(field);
        if (facets.ids.length === 0) continue;
        await query(
          `INSERT INTO ${table} (title_id, ${column})
           SELECT * FROM unnest($1::bigint[], $2::text[])
           ON CONFLICT DO NOTHING`,
          [facets.ids, facets.values],
        );
      }
    });

    return stored;
  }

  /**
   * Search results are upstream candidates; `id` is filled only for titles that are
   * already stored, keyed by `source:externalId`.
   */
  async findStoredIds(
    pairs: readonly { source: string; externalId: string }[],
  ): Promise<Map<string, string>> {
    const stored = new Map<string, string>();
    if (!this.db.configured || pairs.length === 0) return stored;

    const sources = pairs.map((pair) => pair.source);
    const externalIds = pairs.map((pair) => pair.externalId);

    const rows = await this.db.query<{ source: string; external_id: string; id: string }>(
      `SELECT s.id AS source, w.external_id, w.id
         FROM titles w
         JOIN sources s ON s.id = w.source_id
        WHERE (s.id, w.external_id) IN (SELECT * FROM unnest($1::text[], $2::text[]))`,
      [sources, externalIds],
    );

    for (const row of rows) {
      stored.set(`${row.source}:${row.external_id}`, String(row.id));
    }
    return stored;
  }
}

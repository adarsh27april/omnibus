import { Injectable } from "@nestjs/common";
import type { Work, WorkKind } from "@omnibus/shared";
import { DbService } from "../db/db.service";

export interface WorkRow {
  id: string;
  source_id: string;
  external_id: string;
  kind: WorkKind;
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

export const WORK_COLUMNS = `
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
     FROM work_genres g WHERE g.work_id = w.id) AS genres,
  (SELECT coalesce(json_agg(c.country ORDER BY c.country), '[]'::json)
     FROM work_countries c WHERE c.work_id = w.id) AS countries,
  (SELECT coalesce(json_agg(p.platform ORDER BY p.platform), '[]'::json)
     FROM work_platforms p WHERE p.work_id = w.id) AS platforms
`;

function numeric(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toWork(row: WorkRow): Work {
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
export class WorksRepository {
  constructor(private readonly db: DbService) {}

  async findById(workId: string): Promise<Work | null> {
    if (!this.db.configured) return null;

    const rows = await this.db.query<WorkRow>(
      `SELECT ${WORK_COLUMNS} FROM works w WHERE w.id = $1`,
      [workId],
    );
    const row = rows[0];
    return row ? toWork(row) : null;
  }

  /**
   * Search results are upstream candidates; `id` is filled only for works that are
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
         FROM works w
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

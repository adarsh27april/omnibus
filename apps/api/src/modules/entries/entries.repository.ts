import { Injectable } from "@nestjs/common";
import type {
  Entry,
  EntrySort,
  EntryCreate,
  EntryList,
  EntryListQuery,
  EntryUpdate,
  TitleCandidate,
} from "../../shared";
import { DbService } from "../db/db.service";
import { toTitle, TITLE_COLUMNS, type TitleRow } from "../titles/titles.repository";
import { decodeCursor, encodeCursor, InvalidCursorError } from "./cursor";

interface EntryRow extends TitleRow {
  entry_id: string;
  status: Entry["status"];
  progress: number;
  rating: number | null;
  notes: string | null;
  is_favorite: boolean;
  started_at: string | null;
  finished_at: string | null;
  entry_created_at: Date;
  entry_updated_at: Date;
}

const ENTRY_COLUMNS = `
  e.id AS entry_id,
  e.status,
  e.progress,
  e.rating,
  e.notes,
  e.is_favorite,
  to_char(e.started_at, 'YYYY-MM-DD') AS started_at,
  to_char(e.finished_at, 'YYYY-MM-DD') AS finished_at,
  e.created_at AS entry_created_at,
  e.updated_at AS entry_updated_at,
  ${TITLE_COLUMNS}
`;

function toEntry(row: EntryRow): Entry {
  return {
    id: String(row.entry_id),
    title: toTitle(row),
    status: row.status,
    progress: row.progress,
    rating: row.rating,
    notes: row.notes,
    isFavorite: row.is_favorite,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.entry_created_at.toISOString(),
    updatedAt: row.entry_updated_at.toISOString(),
  };
}

const SORT_SQL: Record<
  EntrySort,
  { order: string; cursor: (value: string | number | null) => string }
> = {
  updated_desc: {
    order: "e.updated_at DESC, e.id DESC",
    cursor: () => `(e.updated_at, e.id) < ($6::timestamptz, $7::bigint)`,
  },
  created_desc: {
    order: "e.created_at DESC, e.id DESC",
    cursor: () => `(e.created_at, e.id) < ($6::timestamptz, $7::bigint)`,
  },
  title_asc: {
    order: "lower(w.title) ASC, e.id ASC",
    cursor: () => `(lower(w.title), e.id) > ($6::text, $7::bigint)`,
  },
  rating_desc: {
    order: "coalesce(e.rating, 0) DESC, e.id DESC",
    cursor: () => `(coalesce(e.rating, 0), e.id) < ($6::int, $7::bigint)`,
  },
};

@Injectable()
export class EntriesRepository {
  constructor(private readonly db: DbService) {}

  async findById(userId: string, entryId: string): Promise<Entry | null> {
    const rows = await this.db.query<EntryRow>(
      `SELECT ${ENTRY_COLUMNS}
         FROM user_entries e
         JOIN titles w ON w.id = e.title_id
        WHERE e.id = $1 AND e.user_id = $2`,
      [entryId, userId],
    );
    const row = rows[0];
    return row ? toEntry(row) : null;
  }

  async list(userId: string, query: EntryListQuery): Promise<EntryList> {
    const params: unknown[] = [
      userId,
      query.status ?? null,
      query.kind ?? null,
      query.country ?? null,
      query.genre ?? null,
    ];

    let cursorClause = "";
    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      if (!cursor || cursor.sort !== query.sort) {
        throw new InvalidCursorError();
      }
      params.push(cursor.value, cursor.id);
      cursorClause = `AND ${SORT_SQL[query.sort].cursor(cursor.value)}`;
    }

    params.push(query.limit + 1);

    const rows = await this.db.query<EntryRow>(
      `SELECT ${ENTRY_COLUMNS}
         FROM user_entries e
         JOIN titles w ON w.id = e.title_id
        WHERE e.user_id = $1
          AND ($2::text IS NULL OR e.status = $2)
          AND ($3::text IS NULL OR w.kind = $3)
          AND ($4::text IS NULL OR EXISTS (
                SELECT 1 FROM title_countries c
                 WHERE c.title_id = w.id AND lower(c.country) = lower($4)))
          AND ($5::text IS NULL OR EXISTS (
                SELECT 1 FROM title_genres g
                 WHERE g.title_id = w.id AND lower(g.genre) = lower($5)))
          ${cursorClause}
        ORDER BY ${SORT_SQL[query.sort].order}
        LIMIT $${params.length}`,
      params,
    );

    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;
    const last = page.at(-1);

    const nextCursor =
      hasMore && last
        ? encodeCursor({
            sort: query.sort,
            value:
              query.sort === "title_asc"
                ? last.title
                : query.sort === "rating_desc"
                  ? (last.rating ?? 0)
                  : query.sort === "created_desc"
                    ? last.entry_created_at.toISOString()
                    : last.entry_updated_at.toISOString(),
            id: String(last.entry_id),
          })
        : null;

    return { items: page.map(toEntry), nextCursor };
  }

  async create(userId: string, titleId: string, input: EntryCreate): Promise<{ entry: Entry; created: boolean }> {
    const rows = await this.db.query<{ id: string; inserted: boolean }>(
      `INSERT INTO user_entries
         (user_id, title_id, status, progress, rating, notes, is_favorite, started_at, finished_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, title_id) DO UPDATE
         SET updated_at = user_entries.updated_at
       RETURNING id, (xmax = 0) AS inserted`,
      [
        userId,
        titleId,
        input.status,
        input.progress,
        input.rating ?? null,
        input.notes ?? null,
        input.isFavorite,
        input.startedAt ?? null,
        input.finishedAt ?? null,
      ],
    );

    const row = rows[0];
    if (!row) throw new Error("entry insert returned no row");
    const entry = await this.findById(userId, String(row.id));
    if (!entry) throw new Error("entry disappeared after insert");
    return { entry, created: row.inserted };
  }

  async update(userId: string, entryId: string, patch: EntryUpdate): Promise<Entry | null> {
    const sets: string[] = [];
    const params: unknown[] = [entryId, userId];

    const add = (column: string, value: unknown): void => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (patch.status !== undefined) add("status", patch.status);
    if (patch.progress !== undefined) add("progress", patch.progress);
    if (patch.rating !== undefined) add("rating", patch.rating);
    if (patch.notes !== undefined) add("notes", patch.notes);
    if (patch.isFavorite !== undefined) add("is_favorite", patch.isFavorite);
    if (patch.startedAt !== undefined) add("started_at", patch.startedAt);
    if (patch.finishedAt !== undefined) add("finished_at", patch.finishedAt);

    const rows = await this.db.query<{ id: string }>(
      `UPDATE user_entries
          SET ${sets.join(", ")}, updated_at = now()
        WHERE id = $1 AND user_id = $2
        RETURNING id`,
      params,
    );

    if (!rows[0]) return null;
    return this.findById(userId, entryId);
  }

  async delete(userId: string, entryId: string): Promise<boolean> {
    const rows = await this.db.query<{ id: string }>(
      `DELETE FROM user_entries WHERE id = $1 AND user_id = $2 RETURNING id`,
      [entryId, userId],
    );
    return rows.length > 0;
  }

  /**
   * Upserts a title by (source, externalId) and replaces its facets in one transaction.
   * Search results are candidates; this is the only place a candidate becomes a row.
   */
  async upsertTitle(candidate: TitleCandidate): Promise<string> {
    return this.db.transaction(async (query) => {
      const rows = await query<{ id: string }>(
        `INSERT INTO titles
           (source_id, external_id, kind, title, original_title, year, poster_url,
            overview, original_language, runtime_min, episodes, total_pages,
            rating_external, popularity)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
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
           updated_at = now()
         RETURNING id`,
        [
          candidate.source,
          candidate.externalId,
          candidate.kind,
          candidate.title,
          candidate.originalTitle ?? null,
          candidate.year ?? null,
          candidate.posterUrl ?? null,
          candidate.overview ?? null,
          candidate.originalLanguage ?? null,
          candidate.runtimeMinutes ?? null,
          candidate.episodes ?? null,
          candidate.totalPages ?? null,
          candidate.externalRating ?? null,
          candidate.popularity ?? null,
        ],
      );

      const id = rows[0]?.id;
      if (!id) throw new Error("title upsert returned no row");

      for (const [table, column, values] of [
        ["title_genres", "genre", candidate.genres],
        ["title_countries", "country", candidate.countries],
        ["title_platforms", "platform", candidate.platforms],
      ] as const) {
        await query(`DELETE FROM ${table} WHERE title_id = $1`, [id]);
        if (values.length > 0) {
          await query(
            `INSERT INTO ${table} (title_id, ${column})
             SELECT $1, unnest($2::text[])
             ON CONFLICT DO NOTHING`,
            [id, values],
          );
        }
      }

      return String(id);
    });
  }
}

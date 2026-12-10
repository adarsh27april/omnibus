import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { SearchQuery, SourceReport, Title } from "../../shared";
import { DbService } from "../db/db.service";
import { TITLE_COLUMNS, toTitle, type TitleRow } from "../titles/titles.repository";

export interface CatalogPage {
  results: Title[];
  total: number;
}

export interface LedgerEntry {
  fetchedAt: Date;
  resultCount: number;
}

export interface LedgerWrite {
  queryKey: string;
  query: string;
  filters: Record<string, unknown>;
  resultCount: number;
  sources: SourceReport[];
}

/** Stable key so uppercase, extra whitespace or filter order do not miss the ledger. */
export function normaliseQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normaliseFilters(input: SearchQuery): Record<string, unknown> {
  return {
    kinds: [...input.kinds].sort(),
    countries: [...input.countries].map((value) => value.toLowerCase()).sort(),
    genres: [...input.genres].map((value) => value.toLowerCase()).sort(),
    yearFrom: input.yearFrom ?? null,
    yearTo: input.yearTo ?? null,
  };
}

export function queryKey(input: SearchQuery): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        q: normaliseQuery(input.q),
        filters: normaliseFilters(input),
      }),
    )
    .digest("hex");
}

function escapeLike(query: string): string {
  return query.replace(/[\\%_]/g, (character) => `\\${character}`);
}

@Injectable()
export class CatalogRepository {
  constructor(private readonly db: DbService) {}

  async search(input: SearchQuery): Promise<CatalogPage> {
    if (!this.db.configured) throw new Error("database not configured");

    // One parameter, used by both the count and the page query, so Postgres can infer its type.
    const params: unknown[] = [escapeLike(input.q)];
    const where = [
      `(w.title ILIKE '%' || $1 || '%' ESCAPE '\\'
        OR coalesce(w.original_title, '') ILIKE '%' || $1 || '%' ESCAPE '\\')`,
    ];

    if (input.kinds.length > 0) {
      params.push(input.kinds);
      where.push(`w.kind = ANY($${params.length}::text[])`);
    }
    if (input.yearFrom !== undefined) {
      params.push(input.yearFrom);
      where.push(`w.year >= $${params.length}`);
    }
    if (input.yearTo !== undefined) {
      params.push(input.yearTo);
      where.push(`w.year <= $${params.length}`);
    }
    if (input.countries.length > 0) {
      params.push(input.countries.map((value) => value.toLowerCase()));
      where.push(
        `EXISTS (SELECT 1 FROM title_countries c
                  WHERE c.title_id = w.id AND lower(c.country) = ANY($${params.length}::text[]))`,
      );
    }
    if (input.genres.length > 0) {
      params.push(input.genres.map((value) => value.toLowerCase()));
      where.push(
        `EXISTS (SELECT 1 FROM title_genres g
                  WHERE g.title_id = w.id AND lower(g.genre) = ANY($${params.length}::text[]))`,
      );
    }

    const clause = where.join(" AND ");
    const count = await this.db.query<{ total: string | number }>(
      `SELECT count(*)::int AS total FROM titles w WHERE ${clause}`,
      params,
    );

    const limit = input.limit;
    const offset = (input.page - 1) * input.limit;
    const rows = await this.db.query<TitleRow>(
      `SELECT ${TITLE_COLUMNS}
         FROM titles w
        WHERE ${clause}
        ORDER BY greatest(similarity(w.title, $1),
                          coalesce(similarity(w.original_title, $1), 0)) DESC,
                 w.popularity DESC NULLS LAST,
                 w.last_seen_at DESC,
                 w.id ASC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    return {
      results: rows.map(toTitle),
      total: Number(count[0]?.total ?? 0),
    };
  }

  async readLedger(key: string): Promise<LedgerEntry | null> {
    if (!this.db.configured) throw new Error("database not configured");

    const rows = await this.db.query<{ fetched_at: Date; result_count: number }>(
      `SELECT fetched_at, result_count FROM search_queries WHERE query_key = $1`,
      [key],
    );
    const row = rows[0];
    if (!row) return null;

    return {
      fetchedAt: row.fetched_at instanceof Date ? row.fetched_at : new Date(row.fetched_at),
      resultCount: row.result_count,
    };
  }

  async recordFetch(entry: LedgerWrite): Promise<void> {
    if (!this.db.configured) return;

    await this.db.query(
      `INSERT INTO search_queries
         (query_key, q, filters, result_count, sources, fetched_at, fetch_count)
       VALUES ($1, $2, $3::jsonb, $4, $5::jsonb, now(), 1)
       ON CONFLICT (query_key) DO UPDATE SET
         q = excluded.q,
         filters = excluded.filters,
         result_count = excluded.result_count,
         sources = excluded.sources,
         fetched_at = now(),
         fetch_count = search_queries.fetch_count + 1`,
      [
        entry.queryKey,
        entry.query,
        JSON.stringify(entry.filters),
        entry.resultCount,
        JSON.stringify(entry.sources),
      ],
    );
  }
}

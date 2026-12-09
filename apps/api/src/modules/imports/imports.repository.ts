import { Injectable } from "@nestjs/common";
import type { Import, ImportDetail, ImportRow } from "../../shared";
import { DbService } from "../db/db.service";

interface ImportRowRecord {
  id: string;
  source: Import["source"];
  status: Import["status"];
  total_rows: number;
  matched_rows: number;
  unmatched_rows: number;
  error: string | null;
  created_at: Date | string;
  finished_at: Date | string | null;
}

interface RowRecord {
  id: string;
  title: string | null;
  year: number | null;
  status: string | null;
  progress: number | null;
  rating: number | null;
  matched_title_id: string | null;
  match_confidence: string | number | null;
  error: string | null;
}

const IMPORT_COLUMNS = `
  id, source, status, total_rows, matched_rows, unmatched_rows, error, created_at, finished_at
`;

const isoTimestamp = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

function toImport(row: ImportRowRecord): Import {
  return {
    id: String(row.id),
    source: row.source,
    status: row.status,
    total: row.total_rows,
    matched: row.matched_rows,
    unmatched: row.unmatched_rows,
    error: row.error,
    createdAt: isoTimestamp(row.created_at),
    finishedAt: row.finished_at === null ? null : isoTimestamp(row.finished_at),
  };
}

function toRow(row: RowRecord): ImportRow {
  return {
    id: String(row.id),
    title: row.title,
    year: row.year,
    status: row.status,
    progress: row.progress,
    rating: row.rating,
    matchedTitleId: row.matched_title_id === null ? null : String(row.matched_title_id),
    matchConfidence:
      row.match_confidence === null ? null : Number(row.match_confidence),
    error: row.error,
  };
}

@Injectable()
export class ImportsRepository {
  constructor(private readonly db: DbService) {}

  async create(userId: string, source: Import["source"]): Promise<Import> {
    // `username` is accepted by the API for future worker use, but the schema
    // tracks progress per job only; rows live in `import_rows`.
    const rows = await this.db.query<ImportRowRecord>(
      `INSERT INTO imports (user_id, source, status)
       VALUES ($1, $2, 'pending')
       RETURNING ${IMPORT_COLUMNS}`,
      [userId, source],
    );
    const row = rows[0];
    if (!row) throw new Error("import insert returned no row");
    return toImport(row);
  }

  async list(userId: string): Promise<Import[]> {
    const rows = await this.db.query<ImportRowRecord>(
      `SELECT ${IMPORT_COLUMNS}
         FROM imports
        WHERE user_id = $1
        ORDER BY created_at DESC`,
      [userId],
    );
    return rows.map(toImport);
  }

  async get(userId: string, importId: string): Promise<ImportDetail | null> {
    const imports = await this.db.query<ImportRowRecord>(
      `SELECT ${IMPORT_COLUMNS}
         FROM imports
        WHERE id = $1 AND user_id = $2`,
      [importId, userId],
    );
    const job = imports[0];
    if (!job) return null;

    const rows = await this.db.query<RowRecord>(
      `SELECT id, title, year, status, progress, rating,
              matched_title_id, match_confidence, error
         FROM import_rows
        WHERE import_id = $1
        ORDER BY id`,
      [importId],
    );

    return { ...toImport(job), rows: rows.map(toRow) };
  }
}

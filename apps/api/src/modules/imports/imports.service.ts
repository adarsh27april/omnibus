import { Injectable } from "@nestjs/common";
import { DbService } from "../db/db.service";

@Injectable()
export class ImportsService {
  constructor(private readonly db: DbService) {}

  async createImport(source: string, username: string, fileContent: string) {
    const id = `imp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();

    const result = await this.db.query(
      `INSERT INTO imports (id, source, username, status, total, matched, unmatched, error, created_at)
       VALUES ($1::uuid, $2, $3, 'pending', 0, 0, 0, NULL, $4::timestamptz)
       RETURNING *`,
      [id, source, username, now],
    );

    const row: any = (result as any).rows[0];
    return {
      id: row.id,
      source: row.source,
      username: row.username,
      status: "pending",
      total: row.total,
      matched: row.matched,
      unmatched: row.unmatched,
      error: row.error,
      created_at: row.created_at,
      finished_at: row.finished_at,
    };
  }

  async list(userId: string) {
    const result: any = await this.db.query(
      `SELECT * FROM imports WHERE user_id = $1::uuid ORDER BY created_at DESC`,
      [userId],
    );

    return (result as any).rows.map((row: any) => ({
      id: row.id,
      source: row.source,
      username: row.username,
      status: row.status,
      total: row.total,
      matched: row.matched,
      unmatched: row.unmatched,
      error: row.error,
      created_at: row.created_at,
      finished_at: row.finished_at,
    }));
  }

  async getImport(id: string, userId: string) {
    const result: any = await this.db.query(
      `SELECT * FROM imports WHERE id = $1::uuid AND user_id = $2`,
      [id, userId],
    );

    return (result as any).rows[0] ? {
      id: (result as any).rows[0].id,
      source: (result as any).rows[0].source,
      username: (result as any).rows[0].username,
      status: (result as any).rows[0].status,
      total: (result as any).rows[0].total,
      matched: (result as any).rows[0].matched,
      unmatched: (result as any).rows[0].unmatched,
      error: (result as any).rows[0].error,
      created_at: (result as any).rows[0].created_at,
      finished_at: (result as any).rows[0].finished_at,
    } : null;
  }

  async updateImport(id: string, updates: any) {
    const result: any = await this.db.query(
      `UPDATE imports SET
         status = CASE WHEN $2 IS NOT NULL THEN $2 ELSE status END,
         total = CASE WHEN $3 IS NOT NULL THEN $3 ELSE total END,
         matched = CASE WHEN $4 IS NOT NULL THEN $4 ELSE matched END,
         unmatched = CASE WHEN $5 IS NOT NULL THEN $5 ELSE unmatched END,
         error = CASE WHEN $6 IS NOT NULL THEN $6 ELSE error END,
         finished_at = CASE WHEN $7 IS NOT NULL THEN $7 ELSE finished_at END,
         updated_at = now()
       WHERE id = $1::uuid RETURNING *`,
      [id,
        updates.status,
        updates.total,
        updates.matched,
        updates.unmatched,
        updates.error,
        updates.finished_at,
      ]);

    const row: any = (result as any).rows[0];
    return {
      id: row.id,
      source: row.source,
      status: row.status,
      total: row.total,
      matched: row.matched,
      unmatched: row.unmatched,
      error: row.error,
      created_at: row.created_at,
      finished_at: row.finished_at,
    };
  }
}
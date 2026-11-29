import { Injectable } from "@nestjs/common";
import type { User } from "@omnibus/shared";
import { DbService } from "../db/db.service";

export interface ActiveCode {
  id: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  email_verified_at: Date | null;
  created_at: Date;
}

interface SessionRow extends UserRow {
  session_id: string;
  expires_at: Date;
}

export interface ResolvedSession {
  sessionId: string;
  expiresAt: Date;
  user: User;
}

export interface UpsertedUser {
  user: User;
  isNewUser: boolean;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    emailVerifiedAt: row.email_verified_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}

@Injectable()
export class AuthRepository {
  constructor(private readonly db: DbService) {}

  async invalidateActiveCodes(email: string): Promise<void> {
    await this.db.query(
      `UPDATE email_codes
          SET consumed_at = now()
        WHERE lower(email) = lower($1)
          AND consumed_at IS NULL`,
      [email],
    );
  }

  async insertCode(email: string, codeHash: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      `INSERT INTO email_codes (email, code_hash, expires_at) VALUES ($1, $2, $3)`,
      [email, codeHash, expiresAt],
    );
  }

  async findActiveCode(email: string): Promise<ActiveCode | null> {
    const rows = await this.db.query<{
      id: string;
      code_hash: string;
      attempts: number;
      expires_at: Date;
    }>(
      `SELECT id, code_hash, attempts, expires_at
         FROM email_codes
        WHERE lower(email) = lower($1)
          AND consumed_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1`,
      [email],
    );

    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      codeHash: row.code_hash,
      attempts: row.attempts,
      expiresAt: row.expires_at,
    };
  }

  async incrementAttempts(codeId: string): Promise<number> {
    const rows = await this.db.query<{ attempts: number }>(
      `UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts`,
      [codeId],
    );
    return rows[0]?.attempts ?? 0;
  }

  async consumeCode(codeId: string): Promise<void> {
    await this.db.query(
      `UPDATE email_codes SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL`,
      [codeId],
    );
  }

  async findOrCreateUser(email: string): Promise<UpsertedUser> {
    const rows = await this.db.query<UserRow & { is_new: boolean }>(
      `INSERT INTO users (email, email_verified_at)
       VALUES ($1, now())
       ON CONFLICT (lower(email)) DO UPDATE
         SET email_verified_at = coalesce(users.email_verified_at, now()),
             updated_at = now()
       RETURNING *, (xmax = 0) AS is_new`,
      [email],
    );

    const row = rows[0];
    if (!row) throw new Error("user upsert returned no row");
    return { user: toUser(row), isNewUser: row.is_new };
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent?: string | undefined;
    ip?: string | undefined;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO sessions (user_id, token_hash, expires_at, user_agent, ip)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.userId, input.tokenHash, input.expiresAt, input.userAgent ?? null, input.ip ?? null],
    );
  }

  async findSessionByTokenHash(tokenHash: string): Promise<ResolvedSession | null> {
    const rows = await this.db.query<SessionRow>(
      `SELECT s.id AS session_id,
              s.expires_at,
              u.id,
              u.email,
              u.display_name,
              u.avatar_url,
              u.email_verified_at,
              u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1`,
      [tokenHash],
    );

    const row = rows[0];
    if (!row) return null;
    return { sessionId: row.session_id, expiresAt: row.expires_at, user: toUser(row) };
  }

  async touchSession(sessionId: string): Promise<void> {
    await this.db.query(
      `UPDATE sessions
          SET last_used_at = now(),
              expires_at = now() + interval '30 days'
        WHERE id = $1
          AND last_used_at < now() - interval '1 hour'`,
      [sessionId],
    );
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.db.query(`DELETE FROM sessions WHERE id = $1`, [sessionId]);
  }
}

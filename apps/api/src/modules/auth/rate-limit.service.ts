import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { DbService } from "../db/db.service";

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the current fixed window ends. */
  retryAfter: number;
}

const CLEANUP_EVERY_HITS = 100;
const RETENTION_MS = 24 * 60 * 60 * 1_000;

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: "dependency_down",
    message: "Rate limiting is unavailable. Try again shortly.",
  });
}

/**
 * Fixed-window rate limits in Postgres (ADR-029). Auth writes fail closed: if the
 * database cannot answer, the request is refused with 503 rather than allowed.
 */
@Injectable()
export class RateLimitService {
  private hits = 0;

  constructor(private readonly db: DbService) {}

  async hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const windowMs = windowSeconds * 1_000;
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / windowMs) * windowMs);

    try {
      const rows = await this.db.query<{ count: number }>(
        `INSERT INTO rate_limits (key, window_start, count)
         VALUES ($1, $2, 1)
         ON CONFLICT (key, window_start)
         DO UPDATE SET count = rate_limits.count + 1
         RETURNING count`,
        [key, windowStart],
      );

      const count = rows[0]?.count ?? 1;
      if (count > limit) {
        const remainingMs = windowStart.getTime() + windowMs - now;
        return { allowed: false, retryAfter: Math.max(1, Math.ceil(remainingMs / 1_000)) };
      }

      await this.cleanup(now);
      return { allowed: true, retryAfter: 0 };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw unavailable();
    }
  }

  /** Old windows are dead weight; clear them roughly once every hundred hits. */
  private async cleanup(now: number): Promise<void> {
    this.hits += 1;
    if (this.hits % CLEANUP_EVERY_HITS !== 0) return;

    try {
      await this.db.query("DELETE FROM rate_limits WHERE window_start < $1", [
        new Date(now - RETENTION_MS),
      ]);
    } catch {
      // Housekeeping must never fail a rate-limit check.
    }
  }
}

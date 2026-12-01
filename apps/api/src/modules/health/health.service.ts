import { Injectable } from "@nestjs/common";
import type { Health } from "@omnibus/shared";
import { CacheService } from "../cache/cache.service";
import { DbService } from "../db/db.service";

@Injectable()
export class HealthService {
  constructor(
    private readonly db: DbService,
    private readonly cache: CacheService,
  ) {}

  async check(): Promise<Health> {
    const [database, redis] = await Promise.all([this.db.status(), this.cache.status()]);

    // Postgres is the only hard dependency. Redis is a cache: losing it degrades
    // search latency, it does not take the API down. A missing (not configured)
    // database is degraded, not down — the process is alive, just not wired up.
    const status =
      database === "down"
        ? "down"
        : database === "ok" && redis === "ok"
          ? "ok"
          : "degraded";

    return {
      status,
      version: process.env.APP_VERSION ?? process.env.npm_package_version ?? "0.1.0",
      checks: { database, redis },
    };
  }
}

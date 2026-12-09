import { Injectable } from "@nestjs/common";
import type { Health } from "../../shared";
import { DbService } from "../db/db.service";

@Injectable()
export class HealthService {
  constructor(private readonly db: DbService) {}

  async check(): Promise<Health> {
    const database = await this.db.status();

    // Postgres is the only dependency. A missing (not configured) database is
    // degraded, not down — the process is alive, just not wired up.
    const status = database === "down" ? "down" : database === "ok" ? "ok" : "degraded";

    return {
      status,
      version: process.env.APP_VERSION ?? process.env.npm_package_version ?? "0.1.0",
      checks: { database },
    };
  }
}

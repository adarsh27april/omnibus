import { Injectable } from "@nestjs/common";
import type { Health } from "@omnibus/shared";
import { DbService } from "../db/db.service";

@Injectable()
export class HealthService {
  constructor(private readonly db: DbService) {}

  async check(): Promise<Health> {
    const database = await this.db.status();

    return {
      status: database === "ok" ? "ok" : "degraded",
      version: process.env.APP_VERSION ?? process.env.npm_package_version ?? "0.1.0",
      checks: { database },
    };
  }
}

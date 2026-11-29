import { Inject, Injectable, ServiceUnavailableException, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type QueryResultRow } from "pg";
import { ENV, type Env } from "../../config/env";

export type DbStatus = "ok" | "down" | "not_configured";

export class DbUnavailableError extends ServiceUnavailableException {
  constructor() {
    super({ code: "dependency_down", message: "Database is not available" });
    this.name = "DbUnavailableError";
  }
}

@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly pool: Pool | null;

  constructor(@Inject(ENV) env: Env) {
    this.pool = env.DATABASE_URL
      ? new Pool({
          connectionString: env.DATABASE_URL,
          max: 10,
          connectionTimeoutMillis: 2_000,
        })
      : null;
  }

  get configured(): boolean {
    return this.pool !== null;
  }

  /** Parameterised reads only. Repositories own the SQL; services never do. */
  async query<T extends QueryResultRow>(
    text: string,
    params: readonly unknown[] = [],
  ): Promise<T[]> {
    if (!this.pool) throw new DbUnavailableError();
    const result = await this.pool.query<T>(text, params as unknown[]);
    return result.rows;
  }

  /** Multi-statement writes that must all land or none. */
  async transaction<T>(
    work: (
      query: <R extends QueryResultRow>(text: string, params?: readonly unknown[]) => Promise<R[]>,
    ) => Promise<T>,
  ): Promise<T> {
    if (!this.pool) throw new DbUnavailableError();

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(async <R extends QueryResultRow>(
        text: string,
        params: readonly unknown[] = [],
      ) => (await client.query<R>(text, params as unknown[])).rows);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async status(): Promise<DbStatus> {
    if (!this.pool) return "not_configured";
    try {
      await this.pool.query("select 1");
      return "ok";
    } catch {
      return "down";
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}

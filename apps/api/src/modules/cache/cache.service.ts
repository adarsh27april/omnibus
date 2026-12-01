import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { createClient } from "redis";
import { ENV, type Env } from "../../config/env";

const RETRY_AFTER_MS = 30_000;

/**
 * Redis cache used by search. Redis is never a source of truth: every failure is
 * swallowed and the caller falls back to a live call (ADR-019, search spec).
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly client: ReturnType<typeof createClient> | null = null;
  private connecting: Promise<ReturnType<typeof createClient> | null> | null = null;
  private retryAt = 0;

  constructor(@Inject(ENV) env: Env) {
    if (!env.REDIS_URL) return;

    const client = createClient({
      url: env.REDIS_URL,
      socket: { connectTimeout: 750, reconnectStrategy: false },
    });
    client.on("error", (error: unknown) => {
      this.logger.warn(`redis error: ${error instanceof Error ? error.message : String(error)}`);
    });
    this.client = client;
  }

  get configured(): boolean {
    return this.client !== null;
  }

  private async handle(): Promise<ReturnType<typeof createClient> | null> {
    if (!this.client || Date.now() < this.retryAt) return null;
    if (this.client.isReady) return this.client;

    this.connecting ??= this.client
      .connect()
      .then(() => this.client)
      .catch((error: unknown) => {
        this.logger.warn(
          `redis unavailable, skipping cache: ${error instanceof Error ? error.message : String(error)}`,
        );
        this.retryAt = Date.now() + RETRY_AFTER_MS;
        this.connecting = null;
        return null;
      });

    return this.connecting;
  }

  /** Health probe. Redis is optional: `not_configured` and `down` both degrade, never fail. */
  async status(): Promise<"ok" | "down" | "not_configured"> {
    if (!this.client) return "not_configured";
    const client = await this.handle();
    if (!client) return "down";
    try {
      const pong = await client.ping();
      return pong === "PONG" ? "ok" : "down";
    } catch {
      return "down";
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const client = await this.handle();
    if (!client) return null;

    try {
      const value = await client.get(key);
      return value ? (JSON.parse(value) as T) : null;
    } catch (error) {
      this.logger.warn(`cache read failed: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const client = await this.handle();
    if (!client) return;

    try {
      await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch (error) {
      this.logger.warn(`cache write failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.quit();
    } catch {
      // A dead cache must never block shutdown.
    }
  }
}

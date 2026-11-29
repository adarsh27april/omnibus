import { randomUUID } from "node:crypto";
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from "@nestjs/common";
import { createClient } from "redis";
import { ENV, type Env } from "../../config/env";

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the oldest hit leaves the window. */
  retryAfter: number;
}

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: "dependency_down",
    message: "Rate limiting is unavailable. Try again shortly.",
  });
}

/**
 * Sliding-window rate limits in Redis. Auth writes fail closed (ADR-019):
 * if Redis cannot answer, the request is refused with 503 rather than allowed.
 */
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly client: ReturnType<typeof createClient> | null = null;
  private connecting: Promise<ReturnType<typeof createClient> | null> | null = null;

  constructor(@Inject(ENV) env: Env) {
    if (!env.REDIS_URL) return;

    this.client = createClient({
      url: env.REDIS_URL,
      disableOfflineQueue: true,
      socket: { connectTimeout: 750, reconnectStrategy: false },
    });
    this.client.on("error", () => {
      // Connection errors surface as 503 on the next auth write; no noisy stack per request.
    });
  }

  private async handle(): Promise<ReturnType<typeof createClient>> {
    const client = this.client;
    if (!client) throw unavailable();
    if (client.isReady) return client;

    this.connecting ??= client
      .connect()
      .then(() => client)
      .catch(() => null);

    const connected = await this.connecting;
    if (!connected) {
      this.connecting = null;
      throw unavailable();
    }
    return connected;
  }

  async hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const client = await this.handle();
    const windowMs = windowSeconds * 1_000;
    const now = Date.now();

    try {
      await client.zRemRangeByScore(key, 0, now - windowMs);
      const count = await client.zCard(key);

      if (count >= limit) {
        const oldest = await client.zRangeWithScores(key, 0, 0);
        const oldestScore = oldest[0]?.score ?? now;
        return {
          allowed: false,
          retryAfter: Math.max(1, Math.ceil((oldestScore + windowMs - now) / 1_000)),
        };
      }

      await client.zAdd(key, { score: now, value: `${now}:${randomUUID()}` });
      await client.pExpire(key, windowMs);
      return { allowed: true, retryAfter: 0 };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw unavailable();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.quit();
    } catch {
      // Shutdown must not depend on the cache.
    }
  }
}

import { HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { RequestLike } from "../../common/http.types";
import type { SearchQuery } from "../../shared";
import { AuthService } from "../auth/auth.service";
import { RateLimitService } from "../auth/rate-limit.service";

/** Ten provider fetches per user per hour, counted in the shared rate_limits table. */
export const LIVE_SEARCH_LIMIT = 10;
export const LIVE_SEARCH_WINDOW_SECONDS = 60 * 60;

function rateLimited(retryAfter: number): HttpException {
  return new HttpException(
    {
      title: "Too many requests",
      code: "rate_limited",
      message: "Live search limit reached. Try again later.",
      retryAfter,
    },
    429,
  );
}

@Injectable()
export class LiveSearchPolicy {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimit: RateLimitService,
  ) {}

  /** No-op for catalog reads; `mode=live` needs a session and one quota unit. */
  async enforce(
    request: Pick<RequestLike, "cookies">,
    query: Pick<SearchQuery, "mode">,
  ): Promise<void> {
    if (query.mode !== "live") return;

    const token = request.cookies?.sid;
    if (!token) {
      throw new UnauthorizedException({
        code: "unauthorized",
        message: "Sign in to search the providers.",
      });
    }

    const session = await this.auth.resolveSession(token);
    if (!session) {
      throw new UnauthorizedException({
        code: "session_expired",
        message: "Your session has expired. Sign in again.",
      });
    }

    const result = await this.rateLimit.hit(
      `search-live:${session.user.id}`,
      LIVE_SEARCH_LIMIT,
      LIVE_SEARCH_WINDOW_SECONDS,
    );
    if (!result.allowed) throw rateLimited(result.retryAfter);
  }
}
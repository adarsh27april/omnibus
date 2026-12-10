import { describe, expect, it, vi } from "vitest";
import type { User } from "../../shared";
import type { AuthService } from "../auth/auth.service";
import type { RateLimitService } from "../auth/rate-limit.service";
import {
  LIVE_SEARCH_LIMIT,
  LIVE_SEARCH_WINDOW_SECONDS,
  LiveSearchPolicy,
} from "./live-search.policy";

const user: User = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "reader@example.com",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function setup(options: {
  session?: { user: User; sessionId: string } | null;
  allowed?: boolean;
  retryAfter?: number;
} = {}) {
  const session =
    options.session === undefined ? null : options.session;
  const auth = { resolveSession: vi.fn(async () => session) };
  const rateLimit = {
    hit: vi.fn(async () => ({
      allowed: options.allowed ?? true,
      retryAfter: options.retryAfter ?? 0,
    })),
  };
  return {
    policy: new LiveSearchPolicy(
      auth as unknown as AuthService,
      rateLimit as unknown as RateLimitService,
    ),
    auth,
    rateLimit,
  };
}

describe("LiveSearchPolicy", () => {
  it("does nothing for catalog reads", async () => {
    const { policy, auth, rateLimit } = setup();

    await policy.enforce({ cookies: {} }, {});
    expect(auth.resolveSession).not.toHaveBeenCalled();
    expect(rateLimit.hit).not.toHaveBeenCalled();
  });

  it("rejects live requests without a session cookie", async () => {
    const { policy } = setup();

    await expect(
      policy.enforce({ cookies: {} }, { mode: "live" }),
    ).rejects.toMatchObject({
      status: 401,
      response: { code: "unauthorized" },
    });
  });

  it("rejects an unknown or expired token", async () => {
    const { policy, auth } = setup({ session: null });

    await expect(
      policy.enforce({ cookies: { sid: "stale" } }, { mode: "live" }),
    ).rejects.toMatchObject({
      status: 401,
      response: { code: "session_expired" },
    });
    expect(auth.resolveSession).toHaveBeenCalledWith("stale");
  });

  it("counts one live search against the signed-in user", async () => {
    const { policy, rateLimit } = setup({
      session: { user, sessionId: "session-1" },
    });

    await policy.enforce({ cookies: { sid: "valid" } }, { mode: "live" });

    expect(rateLimit.hit).toHaveBeenCalledWith(
      `search-live:${user.id}`,
      LIVE_SEARCH_LIMIT,
      LIVE_SEARCH_WINDOW_SECONDS,
    );
  });

  it("returns 429 with a retry hint when the quota is exhausted", async () => {
    const { policy } = setup({
      session: { user, sessionId: "session-1" },
      allowed: false,
      retryAfter: 42,
    });

    await expect(
      policy.enforce({ cookies: { sid: "valid" } }, { mode: "live" }),
    ).rejects.toMatchObject({
      status: 429,
      response: { code: "rate_limited", retryAfter: 42 },
    });
  });
});
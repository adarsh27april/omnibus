import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { ServiceUnavailableException } from "@nestjs/common";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.config";
import { AuthRepository } from "../src/modules/auth/auth.repository";
import { EmailService } from "../src/modules/auth/email.service";
import { RateLimitService } from "../src/modules/auth/rate-limit.service";
import {
  createCapturingEmail,
  createMemoryAuthRepository,
  createMemoryRateLimiter,
  type CapturingEmail,
  type MemoryAuthRepository,
  type MemoryRateLimiter,
} from "./auth.fakes";

async function createApp(options: {
  repository?: MemoryAuthRepository;
  email?: CapturingEmail;
  rateLimiter?: MemoryRateLimiter;
} = {}): Promise<{
  app: NestFastifyApplication;
  repository: MemoryAuthRepository;
  email: CapturingEmail;
  rateLimiter: MemoryRateLimiter;
}> {
  const repository = options.repository ?? createMemoryAuthRepository();
  const email = options.email ?? createCapturingEmail();
  const rateLimiter = options.rateLimiter ?? createMemoryRateLimiter();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AuthRepository)
    .useValue(repository)
    .overrideProvider(EmailService)
    .useValue(email)
    .overrideProvider(RateLimitService)
    .useValue(rateLimiter)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, repository, email, rateLimiter };
}

function sidFrom(response: { headers: Record<string, unknown> }): string | undefined {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;
  const match = /(?:^|;\s*)sid=([^;]+)/.exec(String(value ?? ""));
  return match?.[1];
}

async function requestCode(
  app: NestFastifyApplication,
  email: string,
): Promise<{ status: number; body: Record<string, unknown>; headers: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/email/request",
    payload: { email },
  });
  return { status: response.statusCode, body: response.json(), headers: response.headers };
}

async function verifyCode(
  app: NestFastifyApplication,
  email: string,
  code: string,
): Promise<{ status: number; body: Record<string, unknown>; headers: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/email/verify",
    payload: { email, code },
  });
  return { status: response.statusCode, body: response.json(), headers: response.headers };
}

describe("passwordless auth", () => {
  let app: NestFastifyApplication;
  let repository: MemoryAuthRepository;
  let email: CapturingEmail;
  let rateLimiter: MemoryRateLimiter;

  beforeAll(async () => {
    ({ app, repository, email, rateLimiter } = await createApp());
  });

  // The per-IP limiter is shared by every test in this file; reset it so one test's
  // traffic never counts against the next.
  beforeEach(() => {
    rateLimiter.clear();
  });

  afterAll(async () => {
    await app.close();
  });

  it("requests a code with a generic 202 and sends exactly one six-digit code", async () => {
    const response = await requestCode(app, "reader@example.com");

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      message: "If that email can sign in, a code is on its way.",
      retryAfterSeconds: 60,
    });
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]?.to).toBe("reader@example.com");
    expect(email.sent[0]?.code).toMatch(/^\d{6}$/);
  });

  it("rejects an invalid email with validation_failed", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/email/request",
      payload: { email: "not-an-email" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("validation_failed");
    expect(response.json().errors[0].path).toBe("email");
  });

  it("enforces the 60-second resend cooldown with Retry-After", async () => {
    const first = await requestCode(app, "cooldown@example.com");
    expect(first.status).toBe(202);

    const second = await requestCode(app, "cooldown@example.com");

    expect(second.status).toBe(429);
    expect(second.body.code).toBe("rate_limited");
    expect(Number(second.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("escalates the resend wait after every delivered code", async () => {
    const address = "ladder@example.com";

    expect((await requestCode(app, address)).status).toBe(202);

    const blocked = await requestCode(app, address);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(55);

    repository.ageCodes(address, 61_000);
    const second = await requestCode(app, address);
    expect(second.status).toBe(202);
    expect(second.body.retryAfterSeconds).toBe(120);

    const blockedAgain = await requestCode(app, address);
    expect(blockedAgain.status).toBe(429);
    expect(Number(blockedAgain.headers["retry-after"])).toBeGreaterThan(115);
  });

  it("stops at ten codes per day and reports the wait", async () => {
    const address = "daily@example.com";

    for (let sent = 0; sent < 10; sent += 1) {
      expect((await requestCode(app, address)).status).toBe(202);
      repository.ageCodes(address, 61 * 60 * 1_000);
    }

    const eleventh = await requestCode(app, address);
    expect(eleventh.status).toBe(429);
    expect(Number(eleventh.headers["retry-after"])).toBeGreaterThan(12 * 60 * 60);
  });

  it("verifies a code, sets an HttpOnly cookie, resolves /me and logs out", async () => {
    const requested = await requestCode(app, "signin@example.com");
    expect(requested.status).toBe(202);
    const code = email.sent.at(-1)?.code ?? "";

    const verified = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "signin@example.com", code },
    });

    expect(verified.statusCode).toBe(200);
    const body = verified.json();
    expect(body.isNewUser).toBe(true);
    expect(body.user.email).toBe("signin@example.com");
    expect(body.user.emailVerifiedAt).toBeTypeOf("string");

    const cookieHeader = String(verified.headers["set-cookie"]);
    expect(cookieHeader).toContain("sid=");
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");

    const sid = sidFrom(verified);
    expect(sid).toBeTypeOf("string");

    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: `sid=${sid}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().email).toBe("signin@example.com");

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie: `sid=${sid}` },
    });
    expect(logout.statusCode).toBe(204);
    expect(repository.countSessions()).toBe(0);

    const after = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: `sid=${sid}` },
    });
    expect(after.statusCode).toBe(401);
    expect(after.json().code).toBe("session_expired");
  });

  it("locks an address for two hours after five wrong codes", async () => {
    const address = "bruteforce@example.com";
    expect((await requestCode(app, address)).status).toBe(202);
    const code = email.sent.at(-1)?.code ?? "";

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await verifyCode(app, address, "000000");
      expect(response.status).toBe(401);
      expect(response.body.code).toBe("code_invalid");
    }

    const fifth = await verifyCode(app, address, "000000");
    expect(fifth.status).toBe(429);
    expect(fifth.body.code).toBe("sign_in_locked");
    expect(Number(fifth.headers["retry-after"])).toBeGreaterThan(7_000);

    // The lockout outranks the code: the right value and a fresh request both fail.
    const correct = await verifyCode(app, address, code);
    expect(correct.status).toBe(429);
    expect(correct.body.code).toBe("sign_in_locked");

    const blockedRequest = await requestCode(app, address);
    expect(blockedRequest.status).toBe(429);
    expect(blockedRequest.body.code).toBe("sign_in_locked");

    repository.expireLockout(address);
    repository.ageCodes(address, 61_000);
    expect((await requestCode(app, address)).status).toBe(202);
  });

  it("rejects an expired code", async () => {
    await requestCode(app, "expired@example.com");
    const code = email.sent.at(-1)?.code ?? "";
    repository.expireCodes("expired@example.com");

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "expired@example.com", code },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("code_expired");
  });

  it("rejects replay of a consumed code", async () => {
    await requestCode(app, "replay@example.com");
    const code = email.sent.at(-1)?.code ?? "";

    const first = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "replay@example.com", code },
    });
    expect(first.statusCode).toBe(200);

    const replay = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "replay@example.com", code },
    });
    expect(replay.statusCode).toBe(401);
    expect(replay.json().code).toBe("code_expired");
  });

  it("signs an existing user back in without duplicating the account", async () => {
    const usersBefore = repository.countUsers();
    const first = await requestCode(app, "returning@example.com");
    expect(first.status).toBe(202);
    const firstCode = email.sent.at(-1)?.code ?? "";
    const firstVerify = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "returning@example.com", code: firstCode },
    });
    const firstUser = firstVerify.json().user;

    repository.ageCodes("returning@example.com", 61_000);
    await requestCode(app, "returning@example.com");
    const secondCode = email.sent.at(-1)?.code ?? "";
    const secondVerify = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "returning@example.com", code: secondCode },
    });

    expect(secondVerify.statusCode).toBe(200);
    expect(secondVerify.json().isNewUser).toBe(false);
    expect(secondVerify.json().user.id).toBe(firstUser.id);
    expect(repository.countUsers()).toBe(usersBefore + 1);
  });

  it("requires a session for /me", async () => {
    const response = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("unauthorized");
  });

  it("rejects a POST whose Origin does not match APP_ORIGIN", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/email/request",
      headers: { origin: "https://evil.example" },
      payload: { email: "csrf@example.com" },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().code).toBe("forbidden");
  });

  it("accepts a POST from the configured origin", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/email/request",
      headers: { origin: "http://localhost:5173" },
      payload: { email: "same-origin@example.com" },
    });

    expect(response.statusCode).toBe(202);
  });
});

describe("auth when Redis is unavailable", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    ({ app } = await createApp({
      rateLimiter: {
        async hit() {
          throw new ServiceUnavailableException({ code: "dependency_down" });
        },
        clear() {},
      },
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it("fails closed with 503 instead of allowing the request", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/email/request",
      payload: { email: "redis-down@example.com" },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json().code).toBe("dependency_down");
  });
});

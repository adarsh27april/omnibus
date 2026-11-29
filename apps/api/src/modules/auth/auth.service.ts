import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { HttpException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthResult, EmailRequest, EmailRequestResult, EmailVerify } from "@omnibus/shared";
import { codeSecret, ENV, sessionSecret, type Env } from "../../config/env";
import { AuthRepository, type ResolvedSession } from "./auth.repository";
import { EmailService } from "./email.service";
import { RateLimitService } from "./rate-limit.service";

const CODE_TTL_MS = 10 * 60 * 1_000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_ATTEMPTS = 5;

export interface RequestContext {
  ip?: string | undefined;
  userAgent?: string | undefined;
}

interface Verified {
  result: AuthResult;
  token: string;
}

function hmac(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

function codeExpired(): UnauthorizedException {
  return new UnauthorizedException({
    code: "code_expired",
    message: "That code has expired. Request a new one.",
  });
}

function codeInvalid(): UnauthorizedException {
  return new UnauthorizedException({
    code: "code_invalid",
    message: "That code is not correct.",
  });
}

function rateLimited(retryAfter: number): HttpException {
  return new HttpException(
    {
      code: "rate_limited",
      message: "Too many attempts. Try again shortly.",
      retryAfter,
    },
    429,
  );
}

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly rateLimit: RateLimitService,
    private readonly email: EmailService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async requestCode(input: EmailRequest, context: RequestContext): Promise<EmailRequestResult> {
    const ip = context.ip ?? "unknown";

    await this.enforce([
      [`auth:req:cooldown:${input.email}`, 1, 60],
      [`auth:req:email:${input.email}`, 5, 3_600],
      [`auth:req:ip:${ip}`, 20, 3_600],
    ]);

    await this.repository.invalidateActiveCodes(input.email);

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.repository.insertCode(input.email, hmac(code, codeSecret(this.env)), expiresAt);
    await this.email.sendSignInCode({ to: input.email, code });

    return {
      message: "If that email can sign in, a code is on its way.",
      retryAfterSeconds: 60,
    };
  }

  async verifyCode(input: EmailVerify, context: RequestContext): Promise<Verified> {
    const ip = context.ip ?? "unknown";

    await this.enforce([
      [`auth:verify:email:${input.email}`, 10, 600],
      [`auth:verify:ip:${ip}`, 30, 600],
    ]);

    const active = await this.repository.findActiveCode(input.email);
    if (!active) throw codeExpired();

    if (active.expiresAt.getTime() <= Date.now()) {
      await this.repository.consumeCode(active.id);
      throw codeExpired();
    }

    if (active.attempts >= MAX_ATTEMPTS) {
      await this.repository.consumeCode(active.id);
      throw rateLimited(600);
    }

    if (!constantTimeEqual(active.codeHash, hmac(input.code, codeSecret(this.env)))) {
      const attempts = await this.repository.incrementAttempts(active.id);
      if (attempts >= MAX_ATTEMPTS) await this.repository.consumeCode(active.id);
      throw codeInvalid();
    }

    await this.repository.consumeCode(active.id);

    const { user, isNewUser } = await this.repository.findOrCreateUser(input.email);
    await this.enforce([[`auth:session:user:${user.id}`, 10, 3_600]]);

    const token = randomBytes(32).toString("base64url");
    await this.repository.createSession({
      userId: user.id,
      tokenHash: hmac(token, sessionSecret(this.env)),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      userAgent: context.userAgent,
      ip: context.ip,
    });

    return { result: { user, isNewUser }, token };
  }

  async resolveSession(token: string): Promise<ResolvedSession | null> {
    const session = await this.repository.findSessionByTokenHash(
      hmac(token, sessionSecret(this.env)),
    );
    if (!session) return null;

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.repository.deleteSession(session.sessionId);
      return null;
    }

    try {
      await this.repository.touchSession(session.sessionId);
    } catch {
      // Sliding expiry is an optimisation; a failed touch must not sign the user out.
    }
    return session;
  }

  logout(sessionId: string): Promise<void> {
    return this.repository.deleteSession(sessionId);
  }

  /** Applies limits in order; the first refusal wins. */
  private async enforce(limits: [key: string, limit: number, windowSeconds: number][]): Promise<void> {
    for (const [key, limit, windowSeconds] of limits) {
      const result = await this.rateLimit.hit(key, limit, windowSeconds);
      if (!result.allowed) throw rateLimited(result.retryAfter);
    }
  }
}

import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { HttpException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthResult, EmailRequest, EmailRequestResult, EmailVerify } from "../../shared";
import { codeSecret, ENV, sessionSecret, type Env } from "../../config/env";
import { AuthRepository, type CodeActivity, type ResolvedSession } from "./auth.repository";
import { EmailService } from "./email.service";
import { RateLimitService } from "./rate-limit.service";

const CODE_TTL_MS = 10 * 60 * 1_000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_ATTEMPTS = 5;
/** Hard lockout after the fifth wrong code (ADR-035). */
const LOCKOUT_SECONDS = 2 * 60 * 60;
/** Growing wait between codes; index = codes already sent in the last hour. */
const RESEND_LADDER_SECONDS = [60, 120, 300, 900, 3_600];
const SENDS_PER_HOUR = 5;
const SENDS_PER_DAY = 10;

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

function rateLimited(retryAfter: number, message = "Too many attempts. Try again shortly."): HttpException {
  return new HttpException(
    {
      code: "rate_limited",
      message,
      retryAfter,
    },
    429,
  );
}

function lockedOut(retryAfter: number): HttpException {
  return new HttpException(
    {
      code: "sign_in_locked",
      message: `Too many incorrect codes. Try again in ${waitLabel(retryAfter)}.`,
      retryAfter,
    },
    429,
  );
}

function secondsUntil(target: number, now = Date.now()): number {
  return Math.max(1, Math.ceil((target - now) / 1_000));
}

function waitLabel(seconds: number): string {
  if (seconds >= 5_400) {
    const hours = Math.round(seconds / 3_600);
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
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

    await this.assertNotLocked(input.email);

    const activity = await this.repository.codeActivity(input.email);
    const wait = this.resendWaitSeconds(activity);
    if (wait > 0) {
      throw rateLimited(wait, `Please wait ${waitLabel(wait)} before requesting another code.`);
    }

    await this.enforce([[`auth:req:ip:${ip}`, 20, 3_600]]);

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);

    // Send before touching stored codes: if the provider is down, the code the user
    // already holds stays valid and they get a 503 instead of a silent dead end.
    await this.email.sendSignInCode({ to: input.email, code });
    await this.repository.invalidateActiveCodes(input.email);
    await this.repository.insertCode(input.email, hmac(code, codeSecret(this.env)), expiresAt);

    return {
      message: "If that email can sign in, a code is on its way.",
      retryAfterSeconds: this.ladderSeconds(activity.sentLastHour + 1),
    };
  }

  async verifyCode(input: EmailVerify, context: RequestContext): Promise<Verified> {
    const ip = context.ip ?? "unknown";

    await this.assertNotLocked(input.email);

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
      throw lockedOut(
        secondsUntil((await this.repository.lockEmail(input.email, LOCKOUT_SECONDS)).getTime()),
      );
    }

    if (!constantTimeEqual(active.codeHash, hmac(input.code, codeSecret(this.env)))) {
      const attempts = await this.repository.incrementAttempts(active.id);
      if (attempts >= MAX_ATTEMPTS) {
        await this.repository.consumeCode(active.id);
        const until = await this.repository.lockEmail(input.email, LOCKOUT_SECONDS);
        throw lockedOut(secondsUntil(until.getTime()));
      }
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

  /** A live lockout refuses both new codes and new guesses. */
  private async assertNotLocked(email: string): Promise<void> {
    const until = await this.repository.lockoutUntil(email);
    if (until) throw lockedOut(secondsUntil(until.getTime()));
  }

  /** 0 means a code may be sent now; anything else is the remaining wait in seconds. */
  private resendWaitSeconds(activity: CodeActivity): number {
    const now = Date.now();
    const remaining = (target: number): number => Math.max(0, Math.ceil((target - now) / 1_000));

    if (activity.sentLastDay >= SENDS_PER_DAY && activity.oldestInDay) {
      return remaining(activity.oldestInDay.getTime() + 24 * 60 * 60 * 1_000);
    }

    if (activity.sentLastHour >= SENDS_PER_HOUR && activity.oldestInHour) {
      return remaining(activity.oldestInHour.getTime() + 60 * 60 * 1_000);
    }

    if (activity.lastSentAt && activity.sentLastHour > 0) {
      const ladder = this.ladderSeconds(activity.sentLastHour);
      return remaining(activity.lastSentAt.getTime() + ladder * 1_000);
    }

    return 0;
  }

  private ladderSeconds(sentInLastHour: number): number {
    const index = Math.min(Math.max(sentInLastHour, 1), RESEND_LADDER_SECONDS.length) - 1;
    return RESEND_LADDER_SECONDS[index] ?? 60;
  }

  /** Applies limits in order; the first refusal wins. */
  private async enforce(limits: [key: string, limit: number, windowSeconds: number][]): Promise<void> {
    for (const [key, limit, windowSeconds] of limits) {
      const result = await this.rateLimit.hit(key, limit, windowSeconds);
      if (!result.allowed) throw rateLimited(result.retryAfter);
    }
  }
}

import { randomUUID } from "node:crypto";
import type { User } from "@omnibus/shared";
import type { ActiveCode, AuthRepository, ResolvedSession } from "../src/modules/auth/auth.repository";
import type { RateLimitResult } from "../src/modules/auth/rate-limit.service";

interface StoredCode extends ActiveCode {
  email: string;
  consumed: boolean;
  createdAt: number;
}

interface StoredUser extends User {
  emailVerifiedAt: string | null;
}

interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface MemoryAuthRepository {
  expireCodes(email: string): void;
  countUsers(): number;
  countSessions(): number;
  findActiveCode(email: string): Promise<ActiveCode | null>;
  invalidateActiveCodes(email: string): Promise<void>;
  insertCode(email: string, codeHash: string, expiresAt: Date): Promise<void>;
  incrementAttempts(codeId: string): Promise<number>;
  consumeCode(codeId: string): Promise<void>;
  findOrCreateUser(email: string): Promise<{ user: User; isNewUser: boolean }>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent?: string;
    ip?: string;
  }): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<ResolvedSession | null>;
  touchSession(sessionId: string): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
}

export function createMemoryAuthRepository(): MemoryAuthRepository {
  const codes = new Map<string, StoredCode>();
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();

  return {
    expireCodes(email) {
      for (const code of codes.values()) {
        if (code.email === email && !code.consumed) code.expiresAt = new Date(Date.now() - 1_000);
      }
    },
    countUsers: () => users.size,
    countSessions: () => sessions.size,

    async findActiveCode(email) {
      const active = [...codes.values()]
        .filter((code) => code.email === email && !code.consumed)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      return active
        ? {
            id: active.id,
            codeHash: active.codeHash,
            attempts: active.attempts,
            expiresAt: active.expiresAt,
          }
        : null;
    },

    async invalidateActiveCodes(email) {
      for (const code of codes.values()) {
        if (code.email === email && !code.consumed) code.consumed = true;
      }
    },

    async insertCode(email, codeHash, expiresAt) {
      const id = randomUUID();
      codes.set(id, {
        id,
        email,
        codeHash,
        attempts: 0,
        expiresAt,
        consumed: false,
        createdAt: Date.now(),
      });
    },

    async incrementAttempts(codeId) {
      const code = codes.get(codeId);
      if (!code) return 0;
      code.attempts += 1;
      return code.attempts;
    },

    async consumeCode(codeId) {
      const code = codes.get(codeId);
      if (code) code.consumed = true;
    },

    async findOrCreateUser(email) {
      for (const user of users.values()) {
        if (user.email === email) return { user, isNewUser: false };
      }
      const user: StoredUser = {
        id: randomUUID(),
        email,
        displayName: null,
        avatarUrl: null,
        emailVerifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      users.set(user.id, user);
      return { user, isNewUser: true };
    },

    async createSession(input) {
      const id = randomUUID();
      sessions.set(id, {
        id,
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      });
    },

    async findSessionByTokenHash(tokenHash) {
      const session = [...sessions.values()].find((item) => item.tokenHash === tokenHash);
      if (!session) return null;
      const user = users.get(session.userId);
      if (!user) return null;
      return { sessionId: session.id, expiresAt: session.expiresAt, user };
    },

    async touchSession(sessionId) {
      const session = sessions.get(sessionId);
      if (session) session.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000);
    },

    async deleteSession(sessionId) {
      sessions.delete(sessionId);
    },
  };
}

export interface MemoryRateLimiter {
  hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
  clear(): void;
}

export function createMemoryRateLimiter(): MemoryRateLimiter {
  const hits = new Map<string, number[]>();

  return {
    clear() {
      hits.clear();
    },
    async hit(key, limit, windowSeconds) {
      const now = Date.now();
      const from = now - windowSeconds * 1_000;
      const list = (hits.get(key) ?? []).filter((at) => at > from);

      if (list.length >= limit) {
        const oldest = list[0] ?? now;
        hits.set(key, list);
        return {
          allowed: false,
          retryAfter: Math.max(1, Math.ceil((oldest + windowSeconds * 1_000 - now) / 1_000)),
        };
      }

      list.push(now);
      hits.set(key, list);
      return { allowed: true, retryAfter: 0 };
    },
  };
}

export interface CapturingEmail {
  sent: { to: string; code: string }[];
  sendSignInCode(message: { to: string; code: string }): Promise<void>;
}

export function createCapturingEmail(): CapturingEmail {
  const sent: { to: string; code: string }[] = [];
  return {
    sent,
    async sendSignInCode(message) {
      sent.push(message);
    },
  };
}

export type { AuthRepository };

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import type { Entry, EntryCreate, EntryListQuery, EntryUpdate, TitleCandidate } from "../src/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.config";
import { AuthRepository } from "../src/modules/auth/auth.repository";
import { EmailService } from "../src/modules/auth/email.service";
import { RateLimitService } from "../src/modules/auth/rate-limit.service";
import { EntriesRepository } from "../src/modules/entries/entries.repository";
import {
  createCapturingEmail,
  createMemoryAuthRepository,
  createMemoryRateLimiter,
  type CapturingEmail,
  type MemoryAuthRepository,
  type MemoryRateLimiter,
} from "./auth.fakes";

/** In-memory stand-in so the HTTP surface can be tested without Postgres. */
class InMemoryEntriesRepository {
  private nextTitleId = 100;
  private nextEntryId = 1;
  private readonly titles = new Map<string, TitleCandidate & { id: string; updatedAt: string }>();
  private readonly entries = new Map<string, Entry & { userId: string }>();

  private item(titleId: string): Entry["title"] {
    const item = this.titles.get(titleId);
    if (!item) throw new Error(`missing title `);
    return { ...item, backdropUrl: null };
  }

  async findById(userId: string, entryId: string): Promise<Entry | null> {
    const entry = this.entries.get(entryId);
    if (!entry || entry.userId !== userId) return null;
    const { userId: _userId, ...rest } = entry;
    return rest;
  }

  async list(userId: string, query: EntryListQuery): Promise<{ items: Entry[]; nextCursor: null }> {
    const items = [...this.entries.values()]
      .filter((entry) => entry.userId === userId)
      .filter((entry) => !query.status || entry.status === query.status)
      .map(({ userId: _userId, ...entry }) => entry);
    return { items, nextCursor: null };
  }

  async upsertTitle(candidate: TitleCandidate): Promise<string> {
    const id = String(this.nextTitleId++);
    this.titles.set(id, { ...candidate, id, updatedAt: new Date().toISOString() });
    return id;
  }

  async create(
    userId: string,
    titleId: string,
    input: EntryCreate,
  ): Promise<{ entry: Entry; created: boolean }> {
    const existing = [...this.entries.values()].find(
      (entry) => entry.userId === userId && entry.title.id === titleId,
    );
    if (existing) {
      const { userId: _userId, ...entry } = existing;
      return { entry, created: false };
    }

    const now = new Date().toISOString();
    const entry: Entry & { userId: string } = {
      id: String(this.nextEntryId++),
      userId,
      title: this.item(titleId),
      status: input.status,
      progress: input.progress,
      rating: input.rating ?? null,
      notes: input.notes ?? null,
      isFavorite: input.isFavorite,
      startedAt: input.startedAt ?? null,
      finishedAt: input.finishedAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.entries.set(entry.id, entry);
    const { userId: _userId, ...rest } = entry;
    return { entry: rest, created: true };
  }

  async update(userId: string, entryId: string, patch: EntryUpdate): Promise<Entry | null> {
    const entry = this.entries.get(entryId);
    if (!entry || entry.userId !== userId) return null;
    const updated = { ...entry, ...patch, updatedAt: new Date().toISOString() };
    this.entries.set(entryId, updated);
    const { userId: _userId, ...rest } = updated;
    return rest;
  }

  async delete(userId: string, entryId: string): Promise<boolean> {
    const entry = this.entries.get(entryId);
    if (!entry || entry.userId !== userId) return false;
    return this.entries.delete(entryId);
  }
}

function sidFrom(response: { headers: Record<string, unknown> }): string | undefined {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;
  return /(?:^|;\s*)sid=([^;]+)/.exec(String(value ?? ""))?.[1];
}

describe("entries and imports", () => {
  let app: NestFastifyApplication;
  let repository: MemoryAuthRepository;
  let email: CapturingEmail;
  let rateLimiter: MemoryRateLimiter;
  let sid: string;

  const cookie = (token: string) => ({ cookie: `sid=${token}` });

  beforeAll(async () => {
    repository = createMemoryAuthRepository();
    email = createCapturingEmail();
    rateLimiter = createMemoryRateLimiter();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthRepository)
      .useValue(repository)
      .overrideProvider(EmailService)
      .useValue(email)
      .overrideProvider(RateLimitService)
      .useValue(rateLimiter)
      .overrideProvider(EntriesRepository)
      .useValue(new InMemoryEntriesRepository())
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    await app.inject({
      method: "POST",
      url: "/api/auth/email/request",
      payload: { email: "entries@example.com" },
    });
    const code = email.sent.at(-1)?.code;
    const verified = await app.inject({
      method: "POST",
      url: "/api/auth/email/verify",
      payload: { email: "entries@example.com", code },
    });
    sid = sidFrom(verified) ?? "";
  });

  afterAll(async () => {
    await app.close();
  });

  it("rejects unauthenticated access", async () => {
    expect((await app.inject({ method: "GET", url: "/api/entries" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/imports" })).statusCode).toBe(401);
  });

  it("validates query parameters", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/entries?limit=999",
      headers: cookie(sid),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].path).toBe("limit");
  });

  it("creates, reads, updates and deletes an entry from a title candidate", async () => {
    expect(sid).toBeTruthy();
    const created = await app.inject({
      method: "POST",
      url: "/api/entries",
      headers: cookie(sid),
      payload: {
        title: {
          source: "tmdb",
          externalId: "test-1",
          kind: "movie",
          title: "Test Movie",
          year: 2024,
        },
        status: "planned",
      },
    });
    expect(created.statusCode).toBe(201);
    const entry = created.json() as Entry;
    expect(entry.title.title).toBe("Test Movie");
    expect(entry.status).toBe("planned");

    const listed = await app.inject({
      method: "GET",
      url: "/api/entries",
      headers: cookie(sid),
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().items).toHaveLength(1);

    const fetched = await app.inject({
      method: "GET",
      url: `/api/entries/${entry.id}`,
      headers: cookie(sid),
    });
    expect(fetched.statusCode).toBe(200);

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/entries/${entry.id}`,
      headers: cookie(sid),
      payload: { status: "completed", rating: 8 },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ status: "completed", rating: 8 });

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/entries/${entry.id}`,
      headers: cookie(sid),
    });
    expect(removed.statusCode).toBe(204);

    const missing = await app.inject({
      method: "GET",
      url: `/api/entries/${entry.id}`,
      headers: cookie(sid),
    });
    expect(missing.statusCode).toBe(404);
  });
});

import { describe, expect, it } from "vitest";
import { emailRequestSchema, emailVerifySchema } from "./auth";
import { entryCreateSchema, entryUpdateSchema } from "./entry";
import { titleKindSchema } from "./enums";
import { searchQuerySchema } from "./search";
import { titleCandidateSchema } from "./title";

describe("titleKindSchema", () => {
  it("accepts the five kinds", () => {
    for (const kind of ["movie", "series", "anime", "book", "manga"]) {
      expect(titleKindSchema.parse(kind)).toBe(kind);
    }
  });

  it("rejects anything else", () => {
    expect(titleKindSchema.safeParse("podcast").success).toBe(false);
  });
});

describe("emailRequestSchema", () => {
  it("trims and lowercases the address", () => {
    const parsed = emailRequestSchema.parse({ email: "  Person@Example.COM " });
    expect(parsed.email).toBe("person@example.com");
  });

  it("rejects invalid addresses", () => {
    expect(emailRequestSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(emailRequestSchema.safeParse({ email: "a@b.co", admin: true }).success).toBe(false);
  });
});

describe("emailVerifySchema", () => {
  it("accepts a six-digit code", () => {
    expect(emailVerifySchema.parse({ email: "a@b.co", code: "012345" }).code).toBe("012345");
  });

  it("rejects a five-digit code", () => {
    expect(emailVerifySchema.safeParse({ email: "a@b.co", code: "12345" }).success).toBe(false);
  });
});

describe("titleCandidateSchema", () => {
  const candidate = {
    source: "tmdb",
    externalId: "1396",
    kind: "series",
    title: "Breaking Bad",
    year: 2008,
  };

  it("fills array defaults", () => {
    const parsed = titleCandidateSchema.parse(candidate);
    expect(parsed.countries).toEqual([]);
    expect(parsed.genres).toEqual([]);
  });

  it("rejects an out-of-range rating", () => {
    expect(titleCandidateSchema.safeParse({ ...candidate, externalRating: 11 }).success).toBe(false);
  });
});

describe("entryCreateSchema", () => {
  const candidate = {
    source: "tmdb",
    externalId: "1396",
    kind: "series",
    title: "Breaking Bad",
  };

  it("accepts titleId", () => {
    expect(entryCreateSchema.safeParse({ titleId: "42", status: "watching" }).success).toBe(true);
  });

  it("accepts an inline title", () => {
    expect(entryCreateSchema.safeParse({ title: candidate, status: "planned" }).success).toBe(true);
  });

  it("rejects neither", () => {
    expect(entryCreateSchema.safeParse({ status: "planned" }).success).toBe(false);
  });

  it("rejects both", () => {
    expect(
      entryCreateSchema.safeParse({ titleId: "42", title: candidate, status: "planned" }).success,
    ).toBe(false);
  });

  it("rejects a rating of 0", () => {
    expect(entryCreateSchema.safeParse({ titleId: "42", status: "planned", rating: 0 }).success).toBe(
      false,
    );
  });
});

describe("entryUpdateSchema", () => {
  it("accepts a single field", () => {
    expect(entryUpdateSchema.safeParse({ progress: 3 }).success).toBe(true);
  });

  it("rejects an empty patch", () => {
    expect(entryUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("rejects an invalid date", () => {
    expect(entryUpdateSchema.safeParse({ startedAt: "2024-13-01" }).success).toBe(false);
  });
});

describe("searchQuerySchema mode", () => {
  const base = { q: "dune" };

  it("defaults to the catalog when mode is absent, empty or none", () => {
    expect(searchQuerySchema.parse(base).mode).toBeUndefined();
    expect(searchQuerySchema.parse({ ...base, mode: "" }).mode).toBeUndefined();
    expect(searchQuerySchema.parse({ ...base, mode: "none" }).mode).toBeUndefined();
  });

  it("accepts live as the only explicit mode", () => {
    expect(searchQuerySchema.parse({ ...base, mode: "live" }).mode).toBe("live");
    expect(searchQuerySchema.safeParse({ ...base, mode: "auto" }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ ...base, mode: "db" }).success).toBe(false);
  });
});

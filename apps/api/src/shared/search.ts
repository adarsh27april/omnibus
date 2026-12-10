import { z } from "zod";
import { titleKindSchema } from "./enums";
import { titleCandidateSchema } from "./title";

/**
 * `?kinds=anime,manga` is one parameter, comma-separated (OpenAPI `explode: false`).
 * Fastify hands query values over as strings, so normalise before validating.
 */
const csvArray = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null) return [];
      if (typeof value === "string") {
        return value
          .split(",")
          .map((part) => part.trim())
          .filter((part) => part.length > 0);
      }
      return value;
    },
    z.array(item).default([]),
  );

/**
 * Only one explicit value: `live`. Omitting it, or sending `mode=` / `mode=none`, reads the
 * Postgres catalog without calling a provider.
 */
const searchModeSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const normalised = value.trim().toLowerCase();
    return normalised === "" || normalised === "none" ? undefined : normalised;
  },
  z.enum(["live"]).optional(),
);

export const searchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(100),
    mode: searchModeSchema,
    kinds: csvArray(titleKindSchema),
    countries: csvArray(z.string().trim().min(1).max(8)),
    genres: csvArray(z.string().trim().min(1).max(40)),
    yearFrom: z.coerce.number().int().min(1800).max(2200).optional(),
    yearTo: z.coerce.number().int().min(1800).max(2200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine(
    (value) =>
      value.yearFrom === undefined ||
      value.yearTo === undefined ||
      value.yearFrom <= value.yearTo,
    { message: "yearFrom must be less than or equal to yearTo", path: ["yearFrom"] },
  );

export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const SOURCE_STATUSES = ["ok", "timeout", "error", "rate_limited", "disabled"] as const;
export const sourceStatusSchema = z.enum(SOURCE_STATUSES);
export type SourceStatusKind = z.infer<typeof sourceStatusSchema>;

export const sourceReportSchema = z
  .object({
    id: z.string(),
    status: sourceStatusSchema,
    count: z.number().int().nonnegative(),
    error: z.string().nullish(),
  })
  .strict();

export type SourceReport = z.infer<typeof sourceReportSchema>;

export const searchResponseSchema = z
  .object({
    query: z.string(),
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total: z.number().int().nonnegative().nullable(),
    partial: z.boolean(),
    tookMs: z.number().int().nonnegative(),
    sources: z.array(sourceReportSchema),
    results: z.array(titleCandidateSchema),
  })
  .strict();

export type SearchResponse = z.infer<typeof searchResponseSchema>;

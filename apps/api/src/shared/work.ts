import { z } from "zod";
import { workKindSchema } from "./enums";

/**
 * The normalised shape every source adapter returns.
 * Mirrors WorkCandidate in docs/product-specs/openapi.yaml.
 */
export const workCandidateSchema = z
  .object({
    id: z.string().nullish(),
    source: z.string().min(1),
    externalId: z.string().min(1),
    kind: workKindSchema,
    title: z.string().min(1),
    originalTitle: z.string().nullish(),
    year: z.number().int().min(1800).max(2200).nullish(),
    posterUrl: z.string().url().nullish(),
    overview: z.string().nullish(),
    originalLanguage: z.string().nullish(),
    countries: z.array(z.string()).default([]),
    genres: z.array(z.string()).default([]),
    platforms: z.array(z.string()).default([]),
    runtimeMinutes: z.number().int().nonnegative().nullish(),
    episodes: z.number().int().nonnegative().nullish(),
    totalPages: z.number().int().nonnegative().nullish(),
    externalRating: z.number().min(0).max(10).nullish(),
    popularity: z.number().nullish(),
  })
  .strict();

export type WorkCandidate = z.infer<typeof workCandidateSchema>;

/**
 * A stored work. Same shape as a candidate, plus its database identity —
 * mirrors the `Work` schema in docs/product-specs/openapi.yaml.
 */
export const workSchema = workCandidateSchema.extend({
  id: z.string().min(1),
  backdropUrl: z.string().url().nullish(),
  updatedAt: z.string(),
});

export type Work = z.infer<typeof workSchema>;

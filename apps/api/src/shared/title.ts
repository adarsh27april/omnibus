import { z } from "zod";
import { titleKindSchema } from "./enums";

/**
 * The normalised shape every source adapter returns.
 * Mirrors TitleCandidate in docs/product-specs/openapi.yaml.
 */
export const titleCandidateSchema = z
  .object({
    id: z.string().nullish(),
    source: z.string().min(1),
    externalId: z.string().min(1),
    kind: titleKindSchema,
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

export type TitleCandidate = z.infer<typeof titleCandidateSchema>;

/**
 * A stored title. Same shape as a candidate, plus its database identity —
 * mirrors the `Title` schema in docs/product-specs/openapi.yaml.
 */
export const titleSchema = titleCandidateSchema.extend({
  id: z.string().min(1),
  backdropUrl: z.string().url().nullish(),
  updatedAt: z.string(),
});

export type Title = z.infer<typeof titleSchema>;

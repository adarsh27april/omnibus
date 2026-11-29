import { z } from "zod";

export const importStatusSchema = z.enum(["pending", "running", "completed", "failed"]);

export type ImportStatus = z.infer<typeof importStatusSchema>;

export const importRowSchema = z
  .object({
    id: z.string().uuid(),
    source: z.string().min(1),
    external_id: z.string().min(1).optional(),
    title: z.string().nullish(),
    year: z.number().int().nullish(),
    status: importStatusSchema,
    progress: z.number().int().nonnegative().nullish(),
    rating: z.number().int().min(1).max(10).nullish(),
    matched_work_id: z.string().nullish(),
    match_confidence: z.number().nullish(),
    error: z.string().nullish(),
    matched_at: z.string().nullish(),
    created_at: z.string(),
  })
  .strict();

export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z
  .object({
    id: z.string().uuid(),
    source: z.string().min(1),
    username: z.string().nullish(),
    file: z.string().nullish(),
    status: importStatusSchema,
    total: z.number().int().nonnegative().default(0),
    matched: z.number().int().nonnegative().default(0),
    unmatched: z.number().int().nonnegative().default(0),
    error: z.string().nullish(),
    created_at: z.string(),
    finished_at: z.string().nullish(),
  })
  .strict();

export type Import = z.infer<typeof importSchema>;

export const importCreateSchema = z
  .object({
    source: z.string().min(1),
    username: z.string().min(1),
  })
  .strict();

export type ImportCreate = z.infer<typeof importCreateSchema>;

export const importListSchema = z
  .object({
    items: z.array(importSchema),
    nextCursor: z.string().nullish(),
  })
  .strict();

export type ImportList = z.infer<typeof importListSchema>;

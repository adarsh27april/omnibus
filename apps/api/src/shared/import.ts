import { z } from "zod";
import { importSourceSchema } from "./enums";

export const importStatusSchema = z.enum(["pending", "running", "completed", "failed"]);

export type ImportStatus = z.infer<typeof importStatusSchema>;

/** One row inside an import job, mapped from `import_rows` for `GET /imports/{id}`. */
export const importRowSchema = z
  .object({
    id: z.string(),
    title: z.string().nullable().optional(),
    year: z.number().int().nullable().optional(),
    status: z.string().nullable().optional(),
    progress: z.number().int().nullable().optional(),
    rating: z.number().int().min(1).max(10).nullable().optional(),
    matchedTitleId: z.string().nullable().optional(),
    matchConfidence: z.number().nullable().optional(),
    error: z.string().nullable().optional(),
  })
  .strict();

export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z
  .object({
    id: z.string().uuid(),
    source: importSourceSchema,
    status: importStatusSchema,
    total: z.number().int().nonnegative(),
    matched: z.number().int().nonnegative(),
    unmatched: z.number().int().nonnegative(),
    error: z.string().nullable(),
    createdAt: z.string(),
    finishedAt: z.string().nullable(),
  })
  .strict();

export type Import = z.infer<typeof importSchema>;

export const importDetailSchema = importSchema
  .extend({ rows: z.array(importRowSchema) })
  .strict();

export type ImportDetail = z.infer<typeof importDetailSchema>;

export const importCreateSchema = z
  .object({
    source: importSourceSchema,
    username: z.string().min(1).optional(),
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

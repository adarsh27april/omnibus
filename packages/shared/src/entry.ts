import { z } from "zod";
import { entryStatusSchema } from "./enums";
import { workCandidateSchema } from "./work";

const dateSchema = z.string().date();

export const entryCreateSchema = z
  .object({
    workId: z.string().min(1).optional(),
    work: workCandidateSchema.optional(),
    status: entryStatusSchema,
    progress: z.number().int().nonnegative().default(0),
    rating: z.number().int().min(1).max(10).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    isFavorite: z.boolean().default(false),
    startedAt: dateSchema.nullable().optional(),
    finishedAt: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => (value.workId === undefined) !== (value.work === undefined), {
    message: "Provide exactly one of workId or work",
    path: ["workId"],
  });

export type EntryCreate = z.infer<typeof entryCreateSchema>;

export const entryUpdateSchema = z
  .object({
    status: entryStatusSchema.optional(),
    progress: z.number().int().nonnegative().optional(),
    rating: z.number().int().min(1).max(10).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    isFavorite: z.boolean().optional(),
    startedAt: dateSchema.nullable().optional(),
    finishedAt: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export type EntryUpdate = z.infer<typeof entryUpdateSchema>;

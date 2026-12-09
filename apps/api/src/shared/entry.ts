import { z } from "zod";
import { entryStatusSchema, titleKindSchema } from "./enums";
import { titleCandidateSchema, titleSchema } from "./title";

const dateSchema = z.string().date();

export const entryCreateSchema = z
  .object({
    titleId: z.string().min(1).optional(),
    title: titleCandidateSchema.optional(),
    status: entryStatusSchema,
    progress: z.number().int().nonnegative().default(0),
    rating: z.number().int().min(1).max(10).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    isFavorite: z.boolean().default(false),
    startedAt: dateSchema.nullable().optional(),
    finishedAt: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => (value.titleId === undefined) !== (value.title === undefined), {
    message: "Provide exactly one of titleId or title",
    path: ["titleId"],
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

export const entrySchema = z
  .object({
    id: z.string(),
    title: titleSchema,
    status: entryStatusSchema,
    progress: z.number().int().nonnegative(),
    rating: z.number().int().min(1).max(10).nullable(),
    notes: z.string().nullable(),
    isFavorite: z.boolean(),
    startedAt: dateSchema.nullable(),
    finishedAt: dateSchema.nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export type Entry = z.infer<typeof entrySchema>;

export const ENTRY_SORTS = ["updated_desc", "created_desc", "title_asc", "rating_desc"] as const;
export const entrySortSchema = z.enum(ENTRY_SORTS);
export type EntrySort = z.infer<typeof entrySortSchema>;

export const entryListQuerySchema = z
  .object({
    status: entryStatusSchema.optional(),
    kind: titleKindSchema.optional(),
    country: z.string().trim().min(1).max(8).optional(),
    genre: z.string().trim().min(1).max(40).optional(),
    sort: entrySortSchema.default("updated_desc"),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export type EntryListQuery = z.infer<typeof entryListQuerySchema>;

export const entryListSchema = z
  .object({
    items: z.array(entrySchema),
    nextCursor: z.string().nullable(),
  })
  .strict();

export type EntryList = z.infer<typeof entryListSchema>;

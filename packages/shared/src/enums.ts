import { z } from "zod";

export const WORK_KINDS = ["movie", "series", "anime", "book", "manga"] as const;
export const workKindSchema = z.enum(WORK_KINDS);
export type WorkKind = z.infer<typeof workKindSchema>;

export const ENTRY_STATUSES = [
  "planned",
  "watching",
  "reading",
  "completed",
  "on_hold",
  "dropped",
] as const;
export const entryStatusSchema = z.enum(ENTRY_STATUSES);
export type EntryStatus = z.infer<typeof entryStatusSchema>;

export const IMPORT_SOURCES = ["mal", "goodreads", "letterboxd"] as const;
export const importSourceSchema = z.enum(IMPORT_SOURCES);
export type ImportSource = z.infer<typeof importSourceSchema>;

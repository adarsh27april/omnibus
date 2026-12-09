import { z } from "zod";

export const TITLE_KINDS = ["movie", "series", "anime", "book", "manga"] as const;
export const titleKindSchema = z.enum(TITLE_KINDS);
export type TitleKind = z.infer<typeof titleKindSchema>;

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

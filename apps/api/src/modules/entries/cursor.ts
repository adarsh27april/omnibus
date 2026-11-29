import type { EntrySort } from "@omnibus/shared";

export class InvalidCursorError extends Error {
  constructor() {
    super("invalid cursor");
    this.name = "InvalidCursorError";
  }
}

export interface EntryCursor {
  sort: EntrySort;
  value: string | number | null;
  id: string;
}

export function encodeCursor(cursor: EntryCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string): EntryCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<EntryCursor>;
    if (
      typeof parsed.sort !== "string" ||
      !["updated_desc", "created_desc", "title_asc", "rating_desc"].includes(parsed.sort) ||
      typeof parsed.id !== "string"
    ) {
      return null;
    }
    const value = parsed.value;
    if (value !== null && typeof value !== "string" && typeof value !== "number") return null;
    return { sort: parsed.sort as EntrySort, value, id: parsed.id };
  } catch {
    return null;
  }
}

import { AniListAdapter } from "./anilist";
import { OpenLibraryAdapter } from "./openlibrary";
import { TmdbAdapter } from "./tmdb";
import type { AdapterOptions, SourceAdapter } from "./types";

/** Stable tiebreak order for ranking. */
export const SOURCE_PRIORITY = ["tmdb", "anilist", "openlibrary"] as const;

export function sourcePriority(id: string): number {
  const index = (SOURCE_PRIORITY as readonly string[]).indexOf(id);
  return index === -1 ? SOURCE_PRIORITY.length : index;
}

export function buildAdapters(options: AdapterOptions): SourceAdapter[] {
  return [
    new TmdbAdapter(options),
    new AniListAdapter(options),
    new OpenLibraryAdapter(options),
  ];
}

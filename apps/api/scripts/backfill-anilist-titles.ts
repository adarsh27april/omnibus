import "dotenv/config";
import { Client } from "pg";

/**
 * Refreshes stored AniList titles with the current display-title preference:
 * English → romaji → native (native stays in `original_title`).
 *
 * Adapter changes only affect new searches; titles already saved keep the old title.
 * Run this after the preference changes or when you want fresh metadata:
 *
 *   pnpm db:backfill-anilist
 */

const ENDPOINT = "https://graphql.anilist.co";
const BATCH_SIZE = 50; // AniList caps `Page.perPage` at 50.
const QUERY = `query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids) {
      id
      title { romaji english native }
    }
  }
}`;

interface Media {
  id: number;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
}

interface Payload {
  data?: { Page?: { media?: (Media | null)[] | null } | null };
  errors?: { message?: string }[];
}

function clean(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 ? trimmed : null;
}

function displayTitle(media: Media): string | null {
  const english = clean(media.title?.english);
  const romaji = clean(media.title?.romaji);
  const native = clean(media.title?.native);
  // Mirrors mapAniListMedia in apps/api/src/adapters/anilist.ts.
  if (english && romaji && english.toLowerCase() === romaji.toLowerCase()) return romaji;
  return english ?? romaji ?? native;
}

async function fetchBatch(ids: number[]): Promise<Media[]> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "Omnibus/0.1 (+https://omnibus.app)",
    },
    body: JSON.stringify({ query: QUERY, variables: { ids } }),
  });

  if (!response.ok) throw new Error(`AniList responded ${response.status}`);

  const payload = (await response.json()) as Payload;
  if (payload.errors?.length) {
    throw new Error(`AniList GraphQL error: ${payload.errors.map((e) => e.message).join("; ")}`);
  }

  return (payload.data?.Page?.media ?? []).filter((item): item is Media => item !== null);
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env or export it.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const { rows } = await client.query<{ id: string; external_id: string; title: string }>(
      "SELECT id, external_id, title FROM titles WHERE source_id = 'anilist' ORDER BY id",
    );

    if (rows.length === 0) {
      console.log("no stored AniList titles");
      return;
    }

    const byExternalId = new Map(rows.map((row) => [row.external_id, row]));
    const ids = [...byExternalId.keys()]
      .map((value) => Number.parseInt(value, 10))
      .filter((value) => Number.isFinite(value));

    let updated = 0;
    let unchanged = 0;
    const seen = new Set<string>();

    for (let index = 0; index < ids.length; index += BATCH_SIZE) {
      const batch = ids.slice(index, index + BATCH_SIZE);
      const media = await fetchBatch(batch);

      for (const item of media) {
        const externalId = String(item.id);
        const row = byExternalId.get(externalId);
        if (!row) continue;
        seen.add(externalId);

        const title = displayTitle(item);
        const originalTitle = clean(item.title?.native);
        if (!title) continue;

        const result = await client.query(
          `UPDATE titles
              SET title = $1,
                  original_title = COALESCE($2, original_title),
                  updated_at = now()
            WHERE id = $3
              AND (title IS DISTINCT FROM $1
                   OR original_title IS DISTINCT FROM COALESCE($2, original_title))`,
          [title, originalTitle, row.id],
        );

        if (result.rowCount && result.rowCount > 0) {
          console.log(`  ${externalId}: ${row.title} → ${title}`);
          updated += 1;
        } else {
          unchanged += 1;
        }
      }
    }

    const missing = rows.filter((row) => !seen.has(row.external_id));
    for (const row of missing) {
      console.warn(`  ${row.external_id}: not returned by AniList, left as "${row.title}"`);
    }

    console.log(
      `done: ${updated} updated, ${unchanged} unchanged, ${missing.length} missing ` +
        `(${rows.length} stored AniList title(s))`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

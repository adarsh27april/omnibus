import "dotenv/config";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env or export it.");
  }

  const sql = await readFile(
    resolve(dirname(fileURLToPath(import.meta.url)), "../db/seed-sources.sql"),
    "utf8",
  );
  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query(sql);
    const sources = await client.query<{ count: string }>("SELECT count(*) FROM sources");
    const kinds = await client.query<{ count: string }>("SELECT count(*) FROM source_kinds");
    console.log(
      `seeded sources=${sources.rows[0]?.count ?? "0"} source_kinds=${kinds.rows[0]?.count ?? "0"}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

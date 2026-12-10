import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(3001),
  APP_ORIGIN: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().url().optional(),
  TMDB_API_KEY: z.string().min(1).optional(),
  EMAIL_PROVIDER: z.enum(["console"]).default("console"),
  EMAIL_FROM: z.string().email().optional(),
  SESSION_SECRET: z.string().min(32).optional(),
  CODE_SECRET: z.string().min(32).optional(),
  /** Phase 2 of docs/plans/search-catalog.md: answer from Postgres before fanning out. */
  SEARCH_DB_FIRST: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  /** Catalog matches that make a live fetch unnecessary. */
  SEARCH_AUTO_LIVE_MIN: z.coerce.number().int().min(0).max(50).default(5),
});

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol("ENV");

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }

  if (parsed.data.NODE_ENV === "production" && !parsed.data.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production");
  }

  if (
    parsed.data.NODE_ENV === "production" &&
    (!parsed.data.SESSION_SECRET || !parsed.data.CODE_SECRET)
  ) {
    throw new Error("SESSION_SECRET and CODE_SECRET are required in production");
  }

  return parsed.data;
}

/**
 * Deterministic local-only secrets. Production refuses to boot without real ones
 * (see loadEnv), and tests run with NODE_ENV=test.
 */
export const DEV_SESSION_SECRET = "omnibus-dev-session-secret-not-for-production";
export const DEV_CODE_SECRET = "omnibus-dev-code-secret-not-for-production";

export function sessionSecret(env: Env): string {
  return env.SESSION_SECRET ?? DEV_SESSION_SECRET;
}

export function codeSecret(env: Env): string {
  return env.CODE_SECRET ?? DEV_CODE_SECRET;
}

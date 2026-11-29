import type { Provider } from "@nestjs/common";
import { buildAdapters, type SourceAdapter } from "@omnibus/adapters";
import { ENV, type Env } from "../../config/env";

/** Injected so tests can replace the fan-out with fixtures. */
export const ADAPTERS = Symbol("ADAPTERS");

export const adaptersProvider: Provider = {
  provide: ADAPTERS,
  inject: [ENV],
  useFactory: (env: Env): SourceAdapter[] =>
    buildAdapters({
      userAgent: `Omnibus/0.1 (+https://omnibus.app)`,
      tmdbApiKey: env.TMDB_API_KEY,
    }),
};

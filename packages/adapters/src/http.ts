import type { SourceFailure } from "./types";

export const DEFAULT_USER_AGENT = "Omnibus/0.1 (+https://omnibus.app)";

/** A failure the service can report as source status rather than an exception. */
export class UpstreamFailure extends Error {
  constructor(
    readonly failure: SourceFailure,
    message: string,
  ) {
    super(message);
    this.name = "UpstreamFailure";
  }
}

interface RequestOptions {
  signal: AbortSignal;
  userAgent?: string | undefined;
  /** Per-attempt timeout. The caller's signal normally carries the real deadline. */
  timeoutMs?: number;
  /** Retries for idempotent GETs only. Never more than one. */
  retries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(ms: number): number {
  return Math.round(ms * (0.5 + Math.random()));
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

async function attempt(
  url: string,
  init: RequestInit,
  options: RequestOptions,
): Promise<Response> {
  const { signal, userAgent = DEFAULT_USER_AGENT, timeoutMs = 2_000 } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = AbortSignal.any([signal, timeout]);

  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  headers.set("user-agent", userAgent);

  try {
    return await fetch(url, { ...init, headers, signal: combined });
  } catch (error) {
    if (signal.aborted || timeout.aborted) {
      throw new UpstreamFailure("timeout", `timed out after ${timeoutMs}ms`);
    }
    throw new UpstreamFailure("error", error instanceof Error ? error.message : "network error");
  }
}

async function request<T>(url: string, init: RequestInit, options: RequestOptions): Promise<T> {
  const retries = init.method && init.method !== "GET" ? 0 : (options.retries ?? 0);
  let last: UpstreamFailure | undefined;

  for (let index = 0; index <= retries; index += 1) {
    try {
      const response = await attempt(url, init, options);

      if (response.status === 429) {
        throw new UpstreamFailure("rate_limited", `rate limited by ${new URL(url).host}`);
      }
      if (!response.ok) {
        throw new UpstreamFailure("error", `${response.status} ${response.statusText}`.trim());
      }

      return (await response.json()) as T;
    } catch (error) {
      const failure =
        error instanceof UpstreamFailure
          ? error
          : new UpstreamFailure("error", error instanceof Error ? error.message : "request failed");
      last = failure;

      const retryable = failure.failure === "error" || isAbortError(error);
      if (index >= retries || !retryable) break;
      await sleep(jitter(120));
    }
  }

  throw last ?? new UpstreamFailure("error", "request failed");
}

export function getJson<T>(url: string, options: RequestOptions): Promise<T> {
  return request<T>(url, { method: "GET" }, { ...options, retries: options.retries ?? 1 });
}

export function postJson<T>(url: string, body: unknown, options: RequestOptions): Promise<T> {
  return request<T>(
    url,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    options,
  );
}

/** Turns an adapter throw into the typed failure the service reports. */
export function failureFrom(error: unknown): { failure: SourceFailure; error: string } {
  if (error instanceof UpstreamFailure) {
    return { failure: error.failure, error: error.message };
  }
  if (error instanceof Error) {
    return { failure: "error", error: error.message };
  }
  return { failure: "error", error: "unexpected adapter error" };
}

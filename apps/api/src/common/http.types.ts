export interface ReplyLike {
  status(code: number): ReplyLike;
  header(name: string, value: string): ReplyLike;
  send(body: unknown): void;
  setCookie?(name: string, value: string, options?: Record<string, unknown>): ReplyLike;
  clearCookie?(name: string, options?: Record<string, unknown>): ReplyLike;
}

export interface RequestLike {
  url: string;
  id?: string;
  method?: string;
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string | undefined>;
  user?: unknown;
  sessionId?: string;
}

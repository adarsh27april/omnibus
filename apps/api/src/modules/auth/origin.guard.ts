import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type { RequestLike } from "../../common/http.types";
import { ENV, type Env } from "../../config/env";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * SameSite=Lax blocks most cross-site POSTs; this is the second layer from the auth spec.
 * Requests without an Origin/Referer (curl, server-to-server) are allowed.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestLike>();
    const method = request.method ?? "GET";
    if (SAFE_METHODS.has(method)) return true;

    const header = request.headers?.origin ?? request.headers?.referer;
    const origin = Array.isArray(header) ? header[0] : header;
    if (!origin) return true;

    let actual: string;
    try {
      actual = new URL(origin).origin;
    } catch {
      throw new ForbiddenException({ code: "forbidden", message: "Origin not allowed." });
    }

    if (actual !== new URL(this.env.APP_ORIGIN).origin) {
      throw new ForbiddenException({ code: "forbidden", message: "Origin not allowed." });
    }
    return true;
  }
}

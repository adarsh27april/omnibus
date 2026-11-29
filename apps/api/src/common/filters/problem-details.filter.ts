import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Problem, ProblemFieldError } from "@omnibus/shared";
import type { ReplyLike, RequestLike } from "../http.types";

interface HttpErrorBody {
  message?: string | string[];
  error?: string;
  code?: string;
  title?: string;
  errors?: unknown[];
  retryAfter?: number;
}

/** Zod issues carry `path: (string | number)[]`; the contract wants a dotted string. */
function toFieldError(value: unknown): ProblemFieldError {
  if (!value || typeof value !== "object") {
    return { path: "", message: String(value) };
  }
  const issue = value as { path?: unknown; message?: unknown };
  const path = Array.isArray(issue.path)
    ? issue.path.join(".")
    : typeof issue.path === "string"
      ? issue.path
      : "";
  return { path, message: typeof issue.message === "string" ? issue.message : "Invalid value" };
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "error"
  );
}

function titleForStatus(status: number): string {
  switch (status) {
    case 400:
      return "Bad request";
    case 401:
      return "Unauthorized";
    case 403:
      return "Forbidden";
    case 404:
      return "Not found";
    case 409:
      return "Conflict";
    case 422:
      return "Validation failed";
    case 429:
      return "Too many requests";
    case 503:
      return "Service unavailable";
    default:
      return status >= 500 ? "Internal Server Error" : "Request failed";
  }
}

/**
 * Maps every thrown value to an RFC 9457 problem+json response.
 * The full exception is logged for 5xx; clients never see internals.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const reply = http.getResponse<ReplyLike>();
    const request = http.getRequest<RequestLike>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : 500;
    let title = isHttp ? exception.name : "Internal Server Error";
    let detail: string | undefined;
    let code: string | undefined;
    let errors: ProblemFieldError[] | undefined;
    let retryAfter: number | undefined;

    if (isHttp) {
      const body = exception.getResponse();
      if (typeof body === "string") {
        detail = body;
      } else if (body && typeof body === "object") {
        const value = body as HttpErrorBody;
        if (typeof value.title === "string") title = value.title;
        if (typeof value.code === "string") code = value.code;
        if (typeof value.message === "string") detail = value.message;
        if (Array.isArray(value.message)) {
          detail = "Validation failed";
          code ??= "validation_failed";
          errors = value.message.map((message) => ({ path: "", message }));
        }
        if (Array.isArray(value.errors)) errors = value.errors.map(toFieldError);
        if (typeof value.retryAfter === "number") retryAfter = value.retryAfter;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    if (status === 400) code ??= errors ? "validation_failed" : "invalid_request";
    if (status === 404) code ??= "not_found";
    if (status === 401) code ??= "unauthorized";
    if (status === 403) code ??= "forbidden";
    if (status === 429) code ??= "rate_limited";
    if (status >= 500) code ??= "internal_error";

    if (title.endsWith("Exception")) {
      title = titleForStatus(status);
    }

    const problem: Problem = {
      type: `https://omnibus.app/problems/${code ?? slug(title)}`,
      title,
      status,
      ...(detail ? { detail } : {}),
      ...(request?.url ? { instance: request.url } : {}),
      ...(code ? { code } : {}),
      ...(errors ? { errors } : {}),
    };

    if (request?.id) {
      reply.header("x-request-id", request.id);
    }
    if (retryAfter !== undefined) {
      reply.header("Retry-After", String(Math.max(1, Math.ceil(retryAfter))));
    }

    reply.status(status).header("content-type", "application/problem+json").send(problem);
  }
}

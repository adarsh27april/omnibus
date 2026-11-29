import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import {
  emailRequestSchema,
  emailVerifySchema,
  type AuthResult,
  type EmailRequestResult,
  type User,
} from "@omnibus/shared";
import type { ReplyLike, RequestLike } from "../../common/http.types";
import { ENV, type Env } from "../../config/env";
import { AuthService } from "./auth.service";
import { SessionGuard } from "./session.guard";

export class EmailRequestDto extends createZodDto(emailRequestSchema) {}
export class EmailVerifyDto extends createZodDto(emailVerifySchema) {}

const SESSION_COOKIE = "sid";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post("email/request")
  @HttpCode(202)
  request(
    @Body() body: EmailRequestDto,
    @Req() request: RequestLike,
  ): Promise<EmailRequestResult> {
    return this.auth.requestCode(body, {
      ip: request.ip,
      userAgent: this.userAgent(request),
    });
  }

  @Post("email/verify")
  @HttpCode(200)
  async verify(
    @Body() body: EmailVerifyDto,
    @Req() request: RequestLike,
    @Res({ passthrough: true }) reply: ReplyLike,
  ): Promise<AuthResult> {
    const { result, token } = await this.auth.verifyCode(body, {
      ip: request.ip,
      userAgent: this.userAgent(request),
    });

    reply.setCookie?.(SESSION_COOKIE, token, {
      httpOnly: true,
      // Secure is mandatory in production. Local development is plain http.
      secure: this.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return result;
  }

  @Post("logout")
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(
    @Req() request: RequestLike & { sessionId?: string },
    @Res({ passthrough: true }) reply: ReplyLike,
  ): Promise<void> {
    if (request.sessionId) await this.auth.logout(request.sessionId);
    reply.clearCookie?.(SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  @UseGuards(SessionGuard)
  me(@Req() request: RequestLike & { user?: User }): User {
    return request.user as User;
  }

  private userAgent(request: RequestLike): string | undefined {
    const header = request.headers?.["user-agent"];
    return Array.isArray(header) ? header[0] : header;
  }
}

import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { User } from "@omnibus/shared";
import type { RequestLike } from "../../common/http.types";
import { AuthService } from "./auth.service";

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<RequestLike & { user?: User; sessionId?: string }>();

    const token = request.cookies?.sid;
    if (!token) {
      throw new UnauthorizedException({ code: "unauthorized", message: "Sign in required." });
    }

    const session = await this.auth.resolveSession(token);
    if (!session) {
      throw new UnauthorizedException({
        code: "session_expired",
        message: "Your session has expired. Sign in again.",
      });
    }

    request.user = session.user;
    request.sessionId = session.sessionId;
    return true;
  }
}

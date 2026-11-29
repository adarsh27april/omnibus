import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV, type Env } from "../../config/env";

export interface SignInEmail {
  to: string;
  code: string;
}

/**
 * Local transport until OD-1 (Resend / Postmark / SES) is decided. The code is
 * printed, never returned over HTTP. Swapping transports must not change callers.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  async sendSignInCode(message: SignInEmail): Promise<void> {
    if (this.env.EMAIL_PROVIDER !== "console") {
      throw new Error(`Unsupported email provider: ${this.env.EMAIL_PROVIDER}`);
    }

    this.logger.log(
      `[console email] to=${message.to} from=${this.env.EMAIL_FROM ?? "login@omnibus.app"} code=${message.code}`,
    );
  }
}

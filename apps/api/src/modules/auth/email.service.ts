import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ENV, type Env } from "../../config/env";

export interface SignInEmail {
  to: string;
  code: string;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

function emailUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: "email_unavailable",
    message: "We could not send that code. Try again shortly.",
  });
}

/**
 * One interface, two transports. `console` prints the code for local work; `resend`
 * posts it to the provider (ADR-036). Callers never see which one ran, and a delivery
 * failure is a 503, never a silent success.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  async sendSignInCode(message: SignInEmail): Promise<void> {
    switch (this.env.EMAIL_PROVIDER) {
      case "console":
        this.logger.log(
          `[console email] to=${message.to} from=${this.env.EMAIL_FROM ?? "login@omnibus.app"} code=${message.code}`,
        );
        return;
      case "resend":
        await this.sendWithResend(message);
        return;
    }
  }

  private async sendWithResend(message: SignInEmail): Promise<void> {
    let response: Response;
    try {
      response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.env.RESEND_API_KEY ?? ""}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: this.env.EMAIL_FROM,
          to: message.to,
          subject: "Your Omnibus sign-in code",
          text: textBody(message.code),
          html: htmlBody(message.code),
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        `resend_request_failed to=${message.to} reason=${error instanceof Error ? error.message : "unknown"}`,
      );
      throw emailUnavailable();
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      this.logger.error(
        `resend_rejected to=${message.to} status=${response.status} body=${detail.slice(0, 200)}`,
      );
      throw emailUnavailable();
    }
  }
}

function textBody(code: string): string {
  return [
    `Your Omnibus sign-in code is ${code}.`,
    "",
    "It expires in 10 minutes.",
    "If you didn't request it, ignore this email.",
  ].join("\n");
}

function htmlBody(code: string): string {
  return [
    '<div style="font-family:system-ui,sans-serif;line-height:1.5">',
    "<p>Your Omnibus sign-in code is:</p>",
    `<p style="font-size:32px;letter-spacing:0.3em;font-weight:600;font-family:ui-monospace,monospace">${code}</p>`,
    "<p>It expires in 10 minutes.</p>",
    "<p>If you didn't request it, ignore this email.</p>",
    "</div>",
  ].join("");
}

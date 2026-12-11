import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceUnavailableException } from "@nestjs/common";
import { loadEnv } from "../../config/env";
import { EmailService } from "./email.service";

function resendService(): EmailService {
  return new EmailService(
    loadEnv({
      NODE_ENV: "test",
      EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "login@omnibus.app",
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EmailService with the resend transport", () => {
  it("posts the code to the provider with the configured sender", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await resendService().sendSignInCode({ to: "reader@example.com", code: "123456" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer re_test_key");

    const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(payload.from).toBe("login@omnibus.app");
    expect(payload.to).toBe("reader@example.com");
    expect(payload.subject).toBe("Your Omnibus sign-in code");
    expect(String(payload.text)).toContain("123456");
    expect(String(payload.html)).toContain("123456");
  });

  it("fails closed with email_unavailable when the provider rejects", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 422 })));

    const error = await resendService()
      .sendSignInCode({ to: "reader@example.com", code: "123456" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toMatchObject({
      code: "email_unavailable",
    });
  });

  it("fails closed when the network call throws", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("connect ECONNREFUSED");
      }),
    );

    await expect(
      resendService().sendSignInCode({ to: "reader@example.com", code: "123456" }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe("email configuration", () => {
  it("refuses to boot on resend without an API key or sender", () => {
    expect(() => loadEnv({ EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(() => loadEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_x" })).toThrow(
      /EMAIL_FROM/,
    );
  });

  it("keeps the console transport as the default", () => {
    expect(loadEnv({}).EMAIL_PROVIDER).toBe("console");
  });
});

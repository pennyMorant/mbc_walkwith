import { afterEach, describe, expect, it, vi } from "vitest";

import { loadConfig, type AppConfig } from "../src/config/env.js";
import { createMemberEmailVerificationProvider } from "../src/modules/members/auth/member-email-verification.provider.js";

const mail = {
  email: "member@example.org",
  code: "123456",
  expiresInSeconds: 600,
  purpose: "registration" as const
};

const churchName = vi.fn(async () => "Example Church");

function provider(settings: Partial<AppConfig>) {
  return createMemberEmailVerificationProvider({
    ...loadConfig(),
    nodeEnv: "production",
    memberEmailFrom: "Example Church <noreply@example.org>",
    memberEmailReplyTo: "office@example.org",
    ...settings
  }, churchName);
}

const cloudflare = () =>
  provider({
    memberEmailProvider: "cloudflare",
    cloudflareEmailAccountId: "account-1",
    cloudflareEmailApiToken: "token-1"
  })!;

function answerWith(status: number, body: unknown) {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status
      })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const accepted = {
  success: true,
  errors: [],
  result: {
    message_id: "<1@example.org>",
    delivered: [],
    queued: [mail.email],
    permanent_bounces: [],
    suppressed_recipients: []
  }
};

describe("member verification email", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads the Cloudflare settings", () => {
    vi.stubEnv("MEMBER_EMAIL_PROVIDER", "cloudflare");
    vi.stubEnv("CLOUDFLARE_EMAIL_ACCOUNT_ID", "account-1");
    vi.stubEnv("CLOUDFLARE_EMAIL_API_TOKEN", "token-1");
    expect(loadConfig()).toMatchObject({
      memberEmailProvider: "cloudflare",
      cloudflareEmailAccountId: "account-1",
      cloudflareEmailApiToken: "token-1"
    });
  });

  it("is unavailable while a setting is missing", () => {
    expect(provider({ memberEmailProvider: "disabled" })).toBeUndefined();
    expect(
      provider({
        memberEmailProvider: "cloudflare",
        cloudflareEmailAccountId: "account-1",
        cloudflareEmailApiToken: undefined
      })
    ).toBeUndefined();
    expect(
      provider({
        memberEmailProvider: "resend",
        memberEmailResendApiKey: "key-1",
        memberEmailFrom: undefined
      })
    ).toBeUndefined();
  });

  it("sends through Cloudflare with the name apart from the address", async () => {
    const fetchMock = answerWith(200, accepted);
    await cloudflare().sendVerificationCode(mail);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/account-1/email/sending/send"
    );
    expect(init.headers).toMatchObject({ authorization: "Bearer token-1" });
    expect(JSON.parse(init.body as string)).toEqual({
      from: { address: "noreply@example.org", name: "Example Church" },
      to: [mail.email],
      reply_to: "office@example.org",
      subject: "Verify your Example Church account",
      text: "Your verification code is 123456. It expires in 10 minutes."
    });
  });

  it.each([
    [
      "a refused request",
      403,
      { success: false, errors: [{ code: 10204, message: "x" }], result: null },
      "http_403_code_10204"
    ],
    ["an answer that is not JSON", 502, "bad gateway", "http_502"],
    [
      "a bounced address",
      200,
      {
        ...accepted,
        result: { ...accepted.result, permanent_bounces: [mail.email] }
      },
      "recipient_bounced"
    ],
    [
      "a suppressed address",
      200,
      {
        ...accepted,
        result: { ...accepted.result, suppressed_recipients: [mail.email] }
      },
      "recipient_suppressed"
    ]
  ])("reports %s from Cloudflare as not sent", async (_name, status, body, reason) => {
    answerWith(status, body);
    const failure = await cloudflare()
      .sendVerificationCode(mail)
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({
      code: "member_email_delivery_failed",
      evidence: { provider: "cloudflare", reason }
    });
    expect(String(failure)).toContain(reason);
    expect(String(failure)).not.toContain(mail.email);
    expect(String(failure)).not.toContain(mail.code);
  });

  it("takes a sent mail as sent, whatever else the answer holds", async () => {
    for (const result of [null, {}, { ...accepted.result, delivered: [{}] }]) {
      answerWith(200, { success: true, result });
      await cloudflare().sendVerificationCode(mail);
    }
  });

  it("names the church as the settings do, or only says church", async () => {
    const fetchMock = answerWith(200, accepted);
    churchName
      .mockResolvedValueOnce(" Grace\n$& Chapel ")
      .mockResolvedValueOnce("")
      .mockRejectedValueOnce(new Error("no database"));
    for (let sent = 0; sent < 3; sent += 1) {
      await cloudflare().sendVerificationCode(mail);
    }
    const subjects = fetchMock.mock.calls.map(
      ([, init]) => JSON.parse(init.body as string).subject
    );
    expect(subjects).toEqual([
      "Verify your Grace $& Chapel account",
      "Verify your church account",
      "Verify your church account"
    ]);
  });

  it("still sends through Resend", async () => {
    const fetchMock = answerWith(200, { id: "1" });
    await provider({
      memberEmailProvider: "resend",
      memberEmailResendApiKey: "key-1"
    })!.sendVerificationCode(mail);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: "Example Church <noreply@example.org>",
      to: [mail.email],
      reply_to: "office@example.org"
    });
  });
});

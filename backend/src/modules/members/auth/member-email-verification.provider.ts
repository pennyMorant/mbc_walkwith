import { z } from "zod";

import type { AppConfig } from "../../../config/env.js";
import { appError } from "../../../shared/http/app-error.js";
import type { MemberCodePurpose } from "./member-auth.repository.js";

const codeEmails = {
  registration: {
    subject: "Verify your {church} account",
    code: "Your verification code is",
    note: ""
  },
  password_reset: {
    subject: "Reset your {church} password",
    code: "Your password reset code is",
    note: ""
  },
  account_deletion: {
    subject: "Delete your {church} account",
    code: "Your code to delete your account is",
    note: " Entering it deletes the account for good. If you did not ask for this, ignore this email."
  }
};

/** The church's name as its settings hold it, read for each email. */
export type ChurchNameSource = () => Promise<string>;

export type MemberEmailVerificationInput = {
  email: string;
  code: string;
  expiresInSeconds: number;
  purpose: "registration" | MemberCodePurpose;
};

export interface MemberEmailVerificationProvider {
  sendVerificationCode(input: MemberEmailVerificationInput): Promise<void>;
}

export function createMemberEmailVerificationProvider(
  config: AppConfig,
  churchName: ChurchNameSource
): MemberEmailVerificationProvider | undefined {
  if (config.nodeEnv !== "production") {
    return new DevelopmentMemberEmailVerificationProvider();
  }
  const { memberEmailFrom: from } = config;
  if (!from) {
    return undefined;
  }
  const sender = {
    churchName,
    from,
    replyTo: config.memberEmailReplyTo,
    timeoutMs: config.memberEmailHttpTimeoutMs
  };
  if (config.memberEmailProvider === "cloudflare") {
    const { cloudflareEmailAccountId: accountId, cloudflareEmailApiToken } =
      config;
    return accountId && cloudflareEmailApiToken
      ? new CloudflareMemberEmailVerificationProvider({
          ...sender,
          accountId,
          apiToken: cloudflareEmailApiToken
        })
      : undefined;
  }
  if (config.memberEmailProvider === "resend") {
    return config.memberEmailResendApiKey
      ? new ResendMemberEmailVerificationProvider({
          ...sender,
          apiKey: config.memberEmailResendApiKey
        })
      : undefined;
  }
  return undefined;
}

type SenderConfig = {
  churchName: ChurchNameSource;
  from: string;
  replyTo: string | undefined;
  timeoutMs: number;
};

class DevelopmentMemberEmailVerificationProvider
  implements MemberEmailVerificationProvider {
  async sendVerificationCode(_input: MemberEmailVerificationInput): Promise<void> {}
}

class CloudflareMemberEmailVerificationProvider
  implements MemberEmailVerificationProvider {
  constructor(
    private readonly config: SenderConfig & {
      accountId: string;
      apiToken: string;
    }
  ) {}

  async sendVerificationCode(input: MemberEmailVerificationInput): Promise<void> {
    const { accountId, apiToken, from, replyTo, timeoutMs } = this.config;
    const response = await postEmail("cloudflare", {
      url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`,
      token: apiToken,
      timeoutMs,
      body: {
        from: cloudflareAddress(from),
        to: [input.email],
        ...(replyTo ? { reply_to: cloudflareAddress(replyTo) } : {}),
        ...(await codeEmailText(input, this.config.churchName))
      }
    });
    const answer = cloudflareAnswerSchema.safeParse(
      await response.json().catch(() => undefined)
    );
    if (!response.ok || !answer.success || !answer.data.success) {
      const code = answer.data?.errors?.[0]?.code;
      throw emailDeliveryFailed(
        "cloudflare",
        code === undefined
          ? `http_${response.status}`
          : `http_${response.status}_code_${code}`
      );
    }
    // Cloudflare also answers 200 for an address it did not deliver to.
    if (answer.data.result?.permanent_bounces?.length) {
      throw emailDeliveryFailed("cloudflare", "recipient_bounced");
    }
    if (answer.data.result?.suppressed_recipients?.length) {
      throw emailDeliveryFailed("cloudflare", "recipient_suppressed");
    }
  }
}

// Only what is read is checked: a mail already sent must not read as failed.
const cloudflareAnswerSchema = z.object({
  success: z.boolean(),
  errors: z.array(z.object({ code: z.union([z.number(), z.string()]) })).nullish(),
  result: z
    .object({
      permanent_bounces: z.array(z.unknown()).nullish(),
      suppressed_recipients: z.array(z.unknown()).nullish()
    })
    .nullish()
});

/** Cloudflare takes `Name <address>` only as separate fields. */
function cloudflareAddress(value: string) {
  const named = /^(.*)<([^<>]+)>$/.exec(value.trim());
  if (!named) {
    return value.trim();
  }
  const name = named[1]!.trim().replace(/^"(.*)"$/, "$1");
  const address = named[2]!.trim();
  return name ? { address, name } : address;
}

class ResendMemberEmailVerificationProvider
  implements MemberEmailVerificationProvider {
  constructor(private readonly config: SenderConfig & { apiKey: string }) {}

  async sendVerificationCode(input: MemberEmailVerificationInput): Promise<void> {
    const { apiKey, from, replyTo, timeoutMs } = this.config;
    const response = await postEmail("resend", {
      url: "https://api.resend.com/emails",
      token: apiKey,
      timeoutMs,
      body: {
        from,
        to: [input.email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(await codeEmailText(input, this.config.churchName))
      }
    });
    if (!response.ok) {
      throw emailDeliveryFailed("resend", `http_${response.status}`);
    }
  }
}

async function codeEmailText(
  input: MemberEmailVerificationInput,
  churchName: ChurchNameSource
) {
  // An email goes out also when the name cannot be read.
  const name = (await churchName().catch(() => "")).replace(/\s+/g, " ").trim();
  const { subject, code, note } = codeEmails[input.purpose];
  const minutes = Math.ceil(input.expiresInSeconds / 60);
  return {
    subject: subject.replace("{church}", () => name || "church"),
    text: `${code} ${input.code}. It expires in ${minutes} minutes.${note}`
  };
}

type EmailServiceName = "cloudflare" | "resend";

async function postEmail(
  provider: EmailServiceName,
  request: { url: string; token: string; timeoutMs: number; body: unknown }
) {
  try {
    return await fetch(request.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${request.token}`,
        "content-type": "application/json"
      },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(request.timeoutMs)
    });
  } catch {
    throw emailDeliveryFailed(provider, "request_failed");
  }
}

function emailDeliveryFailed(provider: EmailServiceName, reason: string) {
  return appError({
    code: "member_email_delivery_failed",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 502,
    message: `Email verification delivery failed: ${provider} ${reason}.`,
    recoverable: true,
    retryable: true,
    evidence: { provider, reason },
    nextAction: "retry"
  });
}

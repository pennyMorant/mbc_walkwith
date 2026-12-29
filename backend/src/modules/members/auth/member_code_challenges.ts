import type { MemberAuthRequestCodeResponse } from "@mbc/api-contracts";
import { randomInt, randomUUID } from "node:crypto";

import type { AppConfig } from "../../../config/env.js";
import {
  memberEmailVerificationUnavailable,
  memberLoginCodeInvalid
} from "./member-auth-errors.js";
import type {
  MemberAuthRepository,
  MemberCodePurpose,
  MemberCodeProof
} from "./member-auth.repository.js";
import type { MemberEmailVerificationProvider } from "./member-email-verification.provider.js";
import {
  hashMemberAuthCode,
  maskMemberEmail,
  maxMemberAuthCodeAttempts,
  memberAuthCodeExpiresInSeconds,
  memberAuthCodeResendAfterSeconds
} from "./member_auth_code.js";
import { MemberCodeMailer, type MemberAuthLogger } from "./member_code_mailer.js";
import {
  loginCodesLimitedUntil,
  memberLoginCodeCap,
  type MemberLoginCodesLimited
} from "./member_login_code_rules.js";
import { normalizeMemberEmail } from "./member_registration_input.js";

export type MemberCodeRequestResult =
  | { status: "accepted"; response: MemberAuthRequestCodeResponse }
  | MemberLoginCodesLimited;

/** Codes emailed to a member who is not signed in, to prove who asks. */
export class MemberCodeChallenges {
  private readonly mailer: MemberCodeMailer | null;

  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository,
    logger: MemberAuthLogger,
    provider?: MemberEmailVerificationProvider
  ) {
    this.mailer = provider
      ? new MemberCodeMailer(repository, provider, logger)
      : null;
  }

  /**
   * Sends a code to an email that `isRecipient` accepts. Any other email
   * gets the same answers, repeated requests and wrong codes included: its
   * challenge has no code, like one whose email could not be sent.
   */
  async request(
    input: { email: string; purpose: MemberCodePurpose },
    isRecipient: (email: string) => Promise<boolean>
  ): Promise<MemberCodeRequestResult> {
    if (!this.mailer) {
      throw memberEmailVerificationUnavailable();
    }
    const email = normalizeMemberEmail(input.email);
    const deliverable = await isRecipient(email);
    const now = new Date();
    const secondsFromNow = (seconds: number) =>
      new Date(now.getTime() + seconds * 1000);
    const code = randomInt(100000, 1000000).toString();
    const result = await this.repository.requestMemberCode(
      {
        id: randomUUID(),
        email,
        purpose: input.purpose,
        codeHashFor: deliverable
          ? (challengeId) => this.hash(challengeId, email, code)
          : null,
        createdAt: now,
        expiresAt: secondsFromNow(memberAuthCodeExpiresInSeconds)
      },
      {
        ...memberLoginCodeCap(now),
        resendBefore: secondsFromNow(-memberAuthCodeResendAfterSeconds),
        maxFailedAttempts: maxMemberAuthCodeAttempts
      }
    );
    if (result.status === "limited") {
      return loginCodesLimitedUntil(result.retryAt, now);
    }
    const challenge = result.code;
    const expiresInSeconds = Math.max(
      1,
      Math.ceil((challenge.expiresAt.getTime() - now.getTime()) / 1000)
    );
    if (result.codeIsNew) {
      this.mailer.send({
        challengeId: challenge.id,
        codeHash: challenge.codeHash,
        email,
        code,
        expiresInSeconds,
        purpose: input.purpose
      });
    }
    return {
      status: "accepted",
      response: {
        accepted: true,
        challengeId: challenge.id,
        delivery: "email",
        maskedEmail: maskMemberEmail(email),
        expiresInSeconds,
        resendAfterSeconds: memberAuthCodeResendAfterSeconds,
        ...(this.config.nodeEnv === "production" || !result.codeIsNew
          ? {}
          : { devCode: code })
      }
    };
  }

  /** The entered code as the repository checks it, in one transaction. */
  async proof(
    input: { challengeId: string; code: string },
    purpose: MemberCodePurpose
  ): Promise<MemberCodeProof> {
    const challenge = await this.repository.findLoginCodeById(
      input.challengeId
    );
    if (!challenge || challenge.purpose !== purpose) {
      throw memberLoginCodeInvalid();
    }
    return {
      challengeId: input.challengeId,
      completedAt: new Date(),
      codeHash: this.hash(
        input.challengeId,
        normalizeMemberEmail(challenge.email),
        input.code
      ),
      maxFailedAttempts: maxMemberAuthCodeAttempts
    };
  }

  /** Waits for the emails being sent. */
  async stop() {
    await this.mailer?.stop();
  }

  private hash(challengeId: string, email: string, code: string) {
    return hashMemberAuthCode(
      this.config.appUserAuthSecret,
      challengeId,
      email,
      code
    );
  }
}

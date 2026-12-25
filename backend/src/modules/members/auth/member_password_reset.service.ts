import type {
  MemberAuthRequestCodeResponse,
  MemberPasswordResetConfirmRequest,
  MemberPasswordResetRequest
} from "@mbc/api-contracts";
import { randomInt, randomUUID } from "node:crypto";

import type { AppConfig } from "../../../config/env.js";
import { hashPassword } from "../../../shared/security/password-hasher.js";
import {
  memberEmailVerificationUnavailable,
  memberLoginCodeInvalid
} from "./member-auth-errors.js";
import type { MemberAuthRepository } from "./member-auth.repository.js";
import type { MemberEmailVerificationProvider } from "./member-email-verification.provider.js";
import {
  hashMemberAuthCode,
  maskMemberEmail,
  maxMemberAuthCodeAttempts,
  memberAuthCodeExpiresInSeconds,
  memberAuthCodeResendAfterSeconds
} from "./member_auth_code.js";
import {
  loginCodesLimitedUntil,
  memberLoginCodeCap,
  type MemberLoginCodesLimited
} from "./member_login_code_rules.js";
import { normalizeMemberEmail } from "./member_registration_input.js";
import {
  PasswordResetMailer,
  type MemberAuthLogger
} from "./password_reset_mailer.js";

export type PasswordResetRequestResult =
  | { status: "accepted"; response: MemberAuthRequestCodeResponse }
  | MemberLoginCodesLimited;

export class MemberPasswordResetService {
  private readonly mailer: PasswordResetMailer | null;

  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository,
    logger: MemberAuthLogger,
    emailVerificationProvider?: MemberEmailVerificationProvider
  ) {
    this.mailer = emailVerificationProvider
      ? new PasswordResetMailer(repository, emailVerificationProvider, logger)
      : null;
  }

  /**
   * Sends a reset code to an active member with a password. Any other email
   * gets the same answers, repeated requests and wrong codes included: its
   * challenge has no code, like one whose email could not be sent.
   */
  async requestPasswordReset(
    input: MemberPasswordResetRequest
  ): Promise<PasswordResetRequestResult> {
    if (!this.mailer) {
      throw memberEmailVerificationUnavailable();
    }
    const email = normalizeMemberEmail(input.email);
    const credential = await this.repository.findPasswordCredentialByEmail(email);
    const deliverable = Boolean(
      credential?.passwordHash && credential.status === "active"
    );
    const now = new Date();
    const secondsFromNow = (seconds: number) =>
      new Date(now.getTime() + seconds * 1000);
    const code = randomInt(100000, 1000000).toString();
    const result = await this.repository.requestPasswordResetCode(
      {
        id: randomUUID(),
        email,
        codeHashFor: deliverable
          ? (challengeId) =>
              hashMemberAuthCode(
                this.config.appUserAuthSecret,
                challengeId,
                email,
                code
              )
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
        expiresInSeconds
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

  /** Waits for the reset emails being sent. */
  async stop() {
    await this.mailer?.stop();
  }

  async confirmPasswordReset(
    input: MemberPasswordResetConfirmRequest
  ): Promise<{ accepted: true }> {
    const code = await this.repository.findLoginCodeById(input.challengeId);
    if (!code || code.purpose !== "password_reset") {
      throw memberLoginCodeInvalid();
    }
    const completion = await this.repository.completePasswordReset({
      challengeId: input.challengeId,
      completedAt: new Date(),
      codeHash: hashMemberAuthCode(
        this.config.appUserAuthSecret,
        input.challengeId,
        normalizeMemberEmail(code.email),
        input.code
      ),
      passwordHash: await hashPassword(input.password),
      maxFailedAttempts: maxMemberAuthCodeAttempts
    });
    if (completion.status !== "completed") {
      throw memberLoginCodeInvalid();
    }
    return { accepted: true };
  }
}

import type {
  MemberAuthRequestCodeResponse,
  MemberPasswordResetConfirmRequest,
  MemberPasswordResetRequest
} from "@mbc/api-contracts";
import { randomInt, randomUUID } from "node:crypto";

import type { AppConfig } from "../../../config/env.js";
import { hashPassword } from "../../../shared/security/password-hasher.js";
import type { RateLimitDecision } from "../../../shared/http/rate-limiter.js";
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
  maxPasswordResetCodes,
  memberAuthCodeExpiresInSeconds,
  memberAuthCodeResendAfterSeconds,
  passwordResetCodeWindowSeconds,
  undeliveredCodeHash
} from "./member_auth_code.js";
import { normalizeMemberEmail } from "./member_registration_input.js";

export type PasswordResetRequestResult =
  | { status: "accepted"; response: MemberAuthRequestCodeResponse }
  | { status: "limited"; decision: RateLimitDecision };

export class MemberPasswordResetService {
  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository,
    private readonly emailVerificationProvider?: MemberEmailVerificationProvider
  ) {}

  /**
   * Sends a reset code to an active member with a password. Any other email
   * gets the same answers, repeated requests and wrong codes included: its
   * code is stored but was sent to nobody and matches nothing.
   */
  async requestPasswordReset(
    input: MemberPasswordResetRequest
  ): Promise<PasswordResetRequestResult> {
    if (!this.emailVerificationProvider) {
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
    const challengeId = randomUUID();
    const code = randomInt(100000, 1000000).toString();
    const challenge = await this.repository.requestPasswordResetCode(
      {
        id: challengeId,
        email,
        purpose: "password_reset",
        codeHash: deliverable
          ? hashMemberAuthCode(
              this.config.appUserAuthSecret,
              challengeId,
              email,
              code
            )
          : undeliveredCodeHash,
        createdAt: now,
        expiresAt: secondsFromNow(memberAuthCodeExpiresInSeconds)
      },
      {
        resendBefore: secondsFromNow(-memberAuthCodeResendAfterSeconds),
        maxFailedAttempts: maxMemberAuthCodeAttempts,
        countedSince: secondsFromNow(-passwordResetCodeWindowSeconds),
        maxCodes: maxPasswordResetCodes
      }
    );
    if (challenge.status === "limited") {
      return { status: "limited", decision: limitedUntil(challenge.retryAt, now) };
    }
    const sent = challenge.status === "created" && deliverable;
    if (sent) {
      try {
        await this.emailVerificationProvider.sendVerificationCode({
          email,
          code,
          expiresInSeconds: memberAuthCodeExpiresInSeconds,
          purpose: "password_reset"
        });
      } catch (error) {
        await this.repository.deleteLoginCode(challenge.code.id);
        throw error;
      }
    }
    return {
      status: "accepted",
      response: passwordResetResponse(
        challenge.code,
        this.config.nodeEnv,
        sent ? code : undefined
      )
    };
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

function passwordResetResponse(
  challenge: { id: string; email: string; expiresAt: Date },
  nodeEnv: string,
  devCode?: string
): MemberAuthRequestCodeResponse {
  return {
    accepted: true,
    challengeId: challenge.id,
    delivery: "email",
    maskedEmail: maskMemberEmail(challenge.email),
    expiresInSeconds: Math.max(
      1,
      Math.ceil((challenge.expiresAt.getTime() - Date.now()) / 1000)
    ),
    resendAfterSeconds: memberAuthCodeResendAfterSeconds,
    ...(nodeEnv === "production" || !devCode ? {} : { devCode })
  };
}

function limitedUntil(retryAt: Date, now: Date): RateLimitDecision {
  return {
    allowed: false,
    limit: maxPasswordResetCodes,
    remaining: 0,
    resetAt: retryAt.toISOString(),
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((retryAt.getTime() - now.getTime()) / 1000)
    )
  };
}

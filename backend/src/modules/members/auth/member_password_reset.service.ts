import type {
  MemberAuthRequestCodeResponse,
  MemberPasswordResetConfirmRequest,
  MemberPasswordResetRequest
} from "@mbc/api-contracts";
import { randomInt, randomUUID } from "node:crypto";

import type { AppConfig } from "../../../config/env.js";
import { hashPassword } from "../../../shared/security/password-hasher.js";
import type { TokenContext } from "../../admin/auth/admin-auth.service.js";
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
import { normalizeMemberEmail } from "./member_registration_input.js";

export class MemberPasswordResetService {
  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository,
    private readonly emailVerificationProvider?: MemberEmailVerificationProvider
  ) {}

  async requestPasswordReset(
    input: MemberPasswordResetRequest,
    _context: TokenContext
  ): Promise<MemberAuthRequestCodeResponse> {
    const email = normalizeMemberEmail(input.email);
    const now = new Date();
    const credential = await this.repository.findPasswordCredentialByEmail(email);
    if (!credential?.passwordHash || credential.status !== "active") {
      return dummyPasswordResetResponse(email, now);
    }
    if (!this.emailVerificationProvider) {
      throw memberEmailVerificationUnavailable();
    }
    const challengeId = randomUUID();
    const code = randomInt(100000, 1000000).toString();
    const challenge = await this.repository.createOrGetActivePasswordResetCode(
      {
        id: challengeId,
        email,
        purpose: "password_reset",
        codeHash: hashMemberAuthCode(
          this.config.appUserAuthSecret,
          challengeId,
          email,
          code
        ),
        expiresAt: new Date(
          now.getTime() + memberAuthCodeExpiresInSeconds * 1000
        )
      },
      now
    );
    if (challenge.status === "existing") {
      return passwordResetResponse(challenge.code, this.config.nodeEnv);
    }
    const response = passwordResetResponse(
      challenge.code,
      this.config.nodeEnv,
      code
    );
    try {
      await this.emailVerificationProvider.sendVerificationCode({
        email,
        code,
        expiresInSeconds: memberAuthCodeExpiresInSeconds,
        purpose: "password_reset"
      });
    } catch (error) {
      await this.repository.consumeLoginCode(challenge.code.id, new Date());
      throw error;
    }
    return response;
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

function dummyPasswordResetResponse(
  email: string,
  now: Date
): MemberAuthRequestCodeResponse {
  return passwordResetResponse(
    {
      id: randomUUID(),
      email,
      expiresAt: new Date(now.getTime() + memberAuthCodeExpiresInSeconds * 1000)
    },
    "production"
  );
}

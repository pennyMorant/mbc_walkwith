import type { MemberAuthSession, MemberProfile } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import type { AppConfig } from "../../../config/env.js";
import { verifySignedToken } from "../../../shared/security/signed_token.js";
import type { TokenContext } from "../../admin/auth/admin-auth.service.js";
import {
  memberAccountInactive,
  memberCredentialsInvalid,
  memberSessionInvalid
} from "./member-auth-errors.js";
import type { MemberAuthRepository } from "./member-auth.repository.js";
import { normalizeMemberEmail } from "./member_registration_input.js";

const accessTokenExpiresInSeconds = 60 * 60 * 24 * 30;

type MemberTokenPayload = {
  sub: string;
  email: string;
  jti: string;
  type: "member_access";
};

export type VerifiedMemberAccessToken = {
  member: MemberProfile;
  tokenId: string;
  expiresAt: Date;
};

export class MemberAuthSessionService {
  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository
  ) {}

  /**
   * Signs the member in. A sign-in with a password passes the hash it
   * matched, so a password changed meanwhile opens no session.
   */
  async createSession(
    member: MemberProfile,
    context: TokenContext,
    checkedPasswordHash: string | null
  ): Promise<MemberAuthSession> {
    const tokenId = randomUUID();
    const expiresAt = new Date(Date.now() + accessTokenExpiresInSeconds * 1000);
    const result = await this.repository.openSession({
      userId: member.id,
      tokenId,
      expiresAt,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      checkedPasswordHash
    });
    if (result === "password_changed") {
      throw memberCredentialsInvalid();
    }
    if (result === "member_inactive") {
      throw memberAccountInactive();
    }
    const accessToken = jwt.sign(
      {
        sub: member.id,
        email: member.email,
        jti: tokenId,
        type: "member_access"
      } satisfies MemberTokenPayload,
      this.config.appUserAuthSecret,
      { expiresIn: accessTokenExpiresInSeconds }
    );
    return {
      accessToken,
      expiresInSeconds: accessTokenExpiresInSeconds,
      member
    };
  }

  async verifyAccessToken(token: string): Promise<VerifiedMemberAccessToken> {
    if (this.isDebugMemberAccessToken(token)) {
      return this.verifyDebugAccessToken();
    }

    const payload = verifySignedToken<MemberTokenPayload>(
      token,
      this.config.appUserAuthSecret
    );
    if (!payload) {
      throw memberSessionInvalid(
        "Member session is invalid or expired.",
        "jwt_verify_failed"
      );
    }
    if (payload.type !== "member_access" || !payload.jti || !payload.exp) {
      throw memberSessionInvalid(
        "Member session is invalid or expired.",
        "invalid_payload"
      );
    }
    // A failing session store or member lookup is a 500 the App retries, not
    // a rejected token that signs the member out.
    if (!(await this.repository.isSessionActive(payload.jti))) {
      throw memberSessionInvalid("Member session has expired.", "revoked");
    }
    const member = await this.repository.findMemberById(payload.sub);
    if (!member || member.status !== "active") {
      throw memberAccountInactive();
    }
    return {
      member,
      tokenId: payload.jti,
      expiresAt: new Date(payload.exp * 1000)
    };
  }

  async logout(tokenId: string): Promise<void> {
    if (tokenId === debugMemberTokenId) {
      return;
    }
    await this.repository.revokeSession(tokenId, new Date());
  }

  private isDebugMemberAccessToken(token: string): boolean {
    return (
      this.config.nodeEnv !== "production" &&
      this.config.debugMemberAuthBypass &&
      token === this.config.debugMemberAccessToken
    );
  }

  private async verifyDebugAccessToken(): Promise<VerifiedMemberAccessToken> {
    const email = normalizeMemberEmail(this.config.debugMemberEmail);
    const existingMember = await this.repository.findMemberByEmail(email);
    const member =
      existingMember ??
      (await this.repository.createMember({
        email,
        displayName: this.config.debugMemberDisplayName,
        status: "active",
        roles: ["member"],
        appLocale: "en",
        fellowshipGroupId: "friday-fellowship",
        notificationSettings: {
          weeklyBulletin: true,
          sermonPublished: true,
          lifePostPublished: true,
          prayerUpdates: true
        }
      }));

    if (member.status !== "active") {
      throw memberAccountInactive();
    }

    return {
      member,
      tokenId: debugMemberTokenId,
      expiresAt: new Date(Date.now() + accessTokenExpiresInSeconds * 1000)
    };
  }
}

const debugMemberTokenId = "debug-member-access-token";

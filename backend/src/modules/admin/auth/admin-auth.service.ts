import type {
  AdminLoginRequest,
  AdminLoginResponse,
  AdminPermission,
  AdminRefreshTokenResponse,
  AdminRole,
  AdminCreateUserRequest,
  AdminUpdateUserRequest,
  AdminUser
} from "@mbc/api-contracts";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import type { AppConfig } from "../../../config/env.js";
import { verifySignedToken } from "../../../shared/security/signed_token.js";
import {
  adminUserCreateAudit,
  adminUserPasswordAudit,
  adminUserUpdateAudit
} from "../users/admin_user_audit.js";
import { adminLastActiveOwner } from "../users/admin-user-errors.js";
import type {
  AdminAuthRepository,
  AdminUserRecord,
  NewRefreshToken
} from "./admin-auth.repository.js";
import {
  adminCredentialsInvalid,
  adminCurrentPasswordInvalid,
  adminRefreshTokenInvalid,
  adminRefreshTokenSuperseded,
  adminSessionInvalid,
  adminUserEmailConflict,
  adminUserInactive
} from "./admin-auth-errors.js";
import { permissionsForRole, roleHasPermission } from "./admin-rbac.js";
import { hashPassword, verifyPassword } from "./password-hasher.js";

const accessTokenExpiresInSeconds = 15 * 60;
const refreshTokenExpiresInSeconds = 60 * 60 * 24 * 30;

type AdminTokenPayload = {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminUser["status"];
  jti: string;
  type: "admin_access";
  /** The password the session was signed in with (`passwordVersion`). */
  passwordVersion: number | null;
};

export type VerifiedAdminAccessToken = {
  user: AdminUser;
  tokenId: string;
  expiresAt: Date;
};

export type TokenContext = {
  ipAddress: string | null;
  userAgent: string | null;
};

export class AdminAuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly repository: AdminAuthRepository
  ) {}

  get isProduction() {
    return this.config.nodeEnv === "production";
  }

  async bootstrapDevAdmin(): Promise<void> {
    const existing = await this.repository.findUserByEmail(
      this.config.devAdminEmail
    );
    if (existing?.passwordHash) {
      return;
    }
    const passwordHash = await hashPassword(this.config.devAdminPassword);
    if (existing) {
      await this.repository.setPassword(
        existing.id,
        { passwordHash, updatedAt: new Date(), revokedReason: "password_reset" },
        (user) => adminUserPasswordAudit(null, "admin.user.reset_password", user)
      );
      return;
    }
    // Null when another API process starting with this one created it first.
    await this.repository.createUser(
      {
        email: this.config.devAdminEmail,
        name: "Development Admin",
        role: "owner",
        status: "active",
        passwordHash
      },
      (user) => adminUserCreateAudit(null, user)
    );
  }

  async login(
    input: AdminLoginRequest,
    context: TokenContext
  ): Promise<AdminLoginResponse> {
    const user = await this.repository.findUserByEmail(input.email);
    if (
      !user ||
      user.status !== "active" ||
      !(await verifyPassword(input.password, user.passwordHash))
    ) {
      throw adminCredentialsInvalid();
    }

    const refreshToken = newRefreshToken();
    const signedIn = await this.repository.startSession(
      user.id,
      user.passwordHash,
      { ...refreshTokenRow(refreshToken, context), familyId: randomUUID() },
      new Date()
    );
    if (!signedIn) {
      throw adminCredentialsInvalid();
    }
    return this.sessionFor(signedIn, refreshToken);
  }

  async listUsers(): Promise<AdminUser[]> {
    const users = await this.repository.listUsers();
    return users.map(toAdminUser);
  }

  async listActiveUsersWithPermission(
    permission: AdminPermission
  ): Promise<AdminUser[]> {
    const users = await this.repository.listUsers();
    return users
      .filter(
        (user) =>
          user.status === "active" && roleHasPermission(user.role, permission)
      )
      .map(toAdminUser);
  }

  async findActiveUserWithPermission(
    adminUserId: string,
    permission: AdminPermission
  ): Promise<AdminUser | null> {
    const user = await this.repository.findUserById(adminUserId);
    return user?.status === "active" && roleHasPermission(user.role, permission)
      ? toAdminUser(user)
      : null;
  }

  async createUser(
    input: AdminCreateUserRequest,
    actorAdminUserId: string | null
  ): Promise<AdminUser> {
    const user = await this.repository.createUser(
      {
        email: input.email,
        name: input.name,
        role: input.role,
        status: "active",
        passwordHash: await hashPassword(input.password)
      },
      (created) => adminUserCreateAudit(actorAdminUserId, created)
    );
    if (!user) {
      throw adminUserEmailConflict(input.email);
    }
    return toAdminUser(user);
  }

  async updateUser(
    adminUserId: string,
    input: AdminUpdateUserRequest,
    actorAdminUserId: string | null
  ): Promise<AdminUser | null> {
    const result = await this.repository.updateUser(
      adminUserId,
      input,
      (change) => adminUserUpdateAudit(actorAdminUserId, change)
    );
    if (result.status === "last_active_owner") {
      throw adminLastActiveOwner(adminUserId);
    }
    return result.status === "saved" ? toAdminUser(result.user) : null;
  }

  async resetPassword(
    adminUserId: string,
    password: string,
    actorAdminUserId: string | null
  ): Promise<AdminUser | null> {
    const user = await this.repository.setPassword(
      adminUserId,
      {
        passwordHash: await hashPassword(password),
        updatedAt: new Date(),
        revokedReason: "password_reset"
      },
      (updated) =>
        adminUserPasswordAudit(
          actorAdminUserId,
          "admin.user.reset_password",
          updated
        )
    );
    return user ? toAdminUser(user) : null;
  }

  async changePassword(
    adminUserId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<AdminUser> {
    const user = await this.repository.findUserById(adminUserId);
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
      throw adminCurrentPasswordInvalid();
    }

    const updated = await this.repository.setPassword(
      adminUserId,
      {
        passwordHash: await hashPassword(newPassword),
        updatedAt: new Date(),
        revokedReason: "password_changed",
        verifiedPasswordHash: user.passwordHash
      },
      (changed) =>
        adminUserPasswordAudit(
          adminUserId,
          "admin.user.change_password",
          changed
        )
    );
    if (!updated) {
      throw adminCurrentPasswordInvalid();
    }
    return toAdminUser(updated);
  }

  async refresh(
    refreshToken: string,
    context: TokenContext
  ): Promise<AdminRefreshTokenResponse> {
    const replacement = newRefreshToken();
    const result = await this.repository.rotateRefreshToken(
      hashToken(refreshToken),
      refreshTokenRow(replacement, context),
      new Date()
    );
    switch (result.status) {
      case "rotated":
        return this.sessionFor(result.user, replacement);
      case "superseded":
        throw adminRefreshTokenSuperseded();
      case "not_found":
        throw adminRefreshTokenInvalid(
          "not_found",
          "Admin refresh token is invalid."
        );
      case "reused":
        throw adminRefreshTokenInvalid(
          "revoked",
          "Admin refresh token has been revoked."
        );
      case "expired":
        throw adminRefreshTokenInvalid(
          "expired",
          "Admin refresh token has expired."
        );
      case "user_inactive":
        throw adminUserInactive();
    }
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) {
      await this.repository.endSession(hashToken(refreshToken), new Date());
    }
  }

  async revokeAccessToken(
    tokenId: string,
    adminUserId: string,
    expiresAt: Date,
    reason: string
  ): Promise<void> {
    await this.repository.createAccessTokenRevocation({
      tokenId,
      adminUserId,
      expiresAt,
      reason
    });
  }

  async verifyAccessToken(token: string): Promise<VerifiedAdminAccessToken> {
    const payload = verifySignedToken<AdminTokenPayload>(
      token,
      this.config.authSecret
    );
    if (!payload) {
      throw adminSessionInvalid(
        "Admin session is invalid or expired.",
        "jwt_verify_failed"
      );
    }

    if (payload.type !== "admin_access" || !payload.jti || !payload.exp) {
      throw adminSessionInvalid(
        "Admin session is invalid or expired.",
        "invalid_payload"
      );
    }

    // A failing revocation store or user lookup is a retryable 500, not a
    // rejected token that clears the admin's stored session.
    if (await this.repository.isAccessTokenRevoked(payload.jti)) {
      throw adminSessionInvalid("Admin session has been revoked.", "revoked");
    }

    const currentUser = await this.repository.findUserById(payload.sub);
    if (!currentUser || currentUser.status !== "active") {
      throw adminUserInactive();
    }
    if (payload.passwordVersion !== passwordVersion(currentUser)) {
      throw adminSessionInvalid(
        "Admin password has changed. Sign in again.",
        "password_changed"
      );
    }

    return {
      tokenId: payload.jti,
      expiresAt: new Date(payload.exp * 1000),
      user: toAdminUser(currentUser)
    };
  }

  private sessionFor(
    user: AdminUserRecord,
    refreshToken: string
  ): AdminLoginResponse {
    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        jti: randomUUID(),
        type: "admin_access",
        passwordVersion: passwordVersion(user)
      } satisfies AdminTokenPayload,
      this.config.authSecret,
      { expiresIn: accessTokenExpiresInSeconds }
    );

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: accessTokenExpiresInSeconds,
      user: toAdminUser(user),
      permissions: permissionsForRole(user.role)
    };
  }
}

export function permissionsForUser(user: AdminUser): AdminPermission[] {
  return permissionsForRole(user.role);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function newRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

function refreshTokenRow(
  refreshToken: string,
  context: TokenContext
): NewRefreshToken {
  return {
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + refreshTokenExpiresInSeconds * 1000),
    ipAddress: context.ipAddress,
    userAgent: context.userAgent
  };
}

/**
 * Names the account's current password in its access tokens, so a new
 * password ends them at once. Compared for equality: a token's own issue
 * time counts whole seconds, which cannot order a sign-in and a password
 * change within the same second.
 */
function passwordVersion(user: AdminUserRecord): number | null {
  return user.passwordUpdatedAt?.getTime() ?? null;
}

function toAdminUser(user: AdminUserRecord): AdminUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status
  };
}

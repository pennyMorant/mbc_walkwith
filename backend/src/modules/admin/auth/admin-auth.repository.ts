import type { AdminRole, AdminUser, AdminUserStatus } from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../../audit/audit.repository.js";

export type AdminUserRecord = AdminUser & {
  passwordHash: string;
  passwordUpdatedAt: Date | null;
  /** Raised when the account's access tokens must end. */
  sessionVersion: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateAdminUserInput = {
  email: string;
  name: string;
  role: AdminRole;
  status: AdminUserStatus;
  passwordHash: string;
};

export type UpdateAdminUserInput = {
  name?: string | undefined;
  role?: AdminRole | undefined;
  status?: AdminUserStatus | undefined;
};

/** An account as the change's transaction found it and as it left it. */
export type AdminUserChange = {
  before: AdminUserRecord;
  after: AdminUserRecord;
};

export type AdminUserUpdateResult =
  | { status: "saved"; user: AdminUserRecord }
  | { status: "not_found" }
  /** Refused: the change would leave no active owner. */
  | { status: "last_active_owner" };

export type DeletePendingAdminUserResult =
  | "deleted"
  | "not_found"
  /** Refused: the account was approved, or an owner made it. */
  | "not_pending";

export type SetPasswordInput = {
  passwordHash: string;
  updatedAt: Date;
  /** Recorded on the refresh tokens the new password revokes. */
  revokedReason: string;
  /**
   * The hash the caller verified the current password against. When it is no
   * longer the account's, nothing changes.
   */
  verifiedPasswordHash?: string | undefined;
};

export type NewRefreshToken = {
  tokenHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
};

export type RefreshTokenRecord = {
  id: string;
  adminUserId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: string | null;
  replacedByTokenId: string | null;
  createdAt: Date;
};

export type AccessTokenRevocationInput = {
  tokenId: string;
  adminUserId: string;
  expiresAt: Date;
  reason: string;
};

export type RotateRefreshTokenResult =
  | { status: "rotated"; user: AdminUserRecord }
  | {
      status:
        | "not_found"
        | "superseded"
        | "reused"
        | "expired"
        | "user_inactive";
    };

/**
 * Every write below is one transaction. Those that touch an account and its
 * refresh tokens lock the account first, then the tokens, so a refresh or a
 * sign-in cannot slip past a password change or a disabled account.
 */
export interface AdminAuthRepository {
  listUsers(): Promise<AdminUserRecord[]>;
  findUserByEmail(email: string): Promise<AdminUserRecord | null>;
  findUserById(id: string): Promise<AdminUserRecord | null>;
  /** Null when the email already belongs to an account. */
  createUser(
    input: CreateAdminUserInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null>;
  /**
   * Disabling also revokes the account's refresh tokens. An update that
   * changes nothing writes nothing.
   */
  updateUser(
    adminUserId: string,
    input: UpdateAdminUserInput,
    audit: AuditLogBuilder<AdminUserChange>
  ): Promise<AdminUserUpdateResult>;
  /** Deletes an account that still waits for approval, and no other. */
  deletePendingUser(
    adminUserId: string,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<DeletePendingAdminUserResult>;
  /**
   * Sets the password and revokes the account's refresh tokens. Null when
   * the account is gone or its password is no longer the verified one.
   */
  setPassword(
    adminUserId: string,
    input: SetPasswordInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null>;
  /**
   * Records the sign-in and its first refresh token. Null when the account
   * was disabled or its password changed after it was verified.
   */
  startSession(
    adminUserId: string,
    verifiedPasswordHash: string,
    token: NewRefreshToken & { familyId: string },
    now: Date
  ): Promise<AdminUserRecord | null>;
  /** Replaces a refresh token, at most once (`decideRefresh`). */
  rotateRefreshToken(
    tokenHash: string,
    replacement: NewRefreshToken,
    now: Date
  ): Promise<RotateRefreshTokenResult>;
  /** Signs out: revokes the token and every other one of its session. */
  endSession(tokenHash: string, now: Date): Promise<void>;
  createAccessTokenRevocation(input: AccessTokenRevocationInput): Promise<void>;
  isAccessTokenRevoked(tokenId: string): Promise<boolean>;
}

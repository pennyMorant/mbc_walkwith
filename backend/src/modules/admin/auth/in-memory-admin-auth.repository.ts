import { randomUUID } from "node:crypto";

import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../../audit/deferred_audit_writer.js";
import type {
  AccessTokenRevocationInput,
  AdminAuthRepository,
  AdminUserChange,
  AdminUserRecord,
  AdminUserUpdateResult,
  CreateAdminUserInput,
  DeletePendingAdminUserResult,
  NewRefreshToken,
  RefreshTokenRecord,
  RotateRefreshTokenResult,
  SetPasswordInput,
  UpdateAdminUserInput
} from "./admin-auth.repository.js";
import {
  decideRefresh,
  isActiveOwner,
  mayRemoveOwner,
  refreshTokenRotatedReason
} from "./admin_session_rules.js";

export class InMemoryAdminAuthRepository implements AdminAuthRepository {
  private users = new Map<string, AdminUserRecord>();
  private refreshTokens = new Map<string, RefreshTokenRecord>();
  private revokedAccessTokens = new Map<string, AccessTokenRevocationInput>();

  constructor(private readonly audit: AuditLogWriter) {}

  async listUsers(): Promise<AdminUserRecord[]> {
    return [...this.users.values()].sort((a, b) =>
      a.email.localeCompare(b.email)
    );
  }

  async findUserByEmail(email: string): Promise<AdminUserRecord | null> {
    const normalizedEmail = normalizeEmail(email);
    return (
      [...this.users.values()].find(
        (user) => normalizeEmail(user.email) === normalizedEmail
      ) ?? null
    );
  }

  async findUserById(id: string): Promise<AdminUserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUser(
    input: CreateAdminUserInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null> {
    const now = new Date();
    const user: AdminUserRecord = {
      id: randomUUID(),
      email: normalizeEmail(input.email),
      name: input.name,
      role: input.role,
      status: input.status,
      passwordHash: input.passwordHash,
      passwordUpdatedAt: now,
      sessionVersion: 1,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now
    };
    return this.auditedChange(user.id, async (writer) => {
      // The Postgres unique email.
      if ([...this.users.values()].some((other) => other.email === user.email)) {
        return null;
      }
      this.users.set(user.id, user);
      await writer.record(audit(user));
      return user;
    });
  }

  async updateUser(
    adminUserId: string,
    input: UpdateAdminUserInput,
    audit: AuditLogBuilder<AdminUserChange>
  ): Promise<AdminUserUpdateResult> {
    return this.auditedChange(adminUserId, async (writer) => {
      const before = this.users.get(adminUserId);
      if (!before) {
        return { status: "not_found" };
      }
      if (
        mayRemoveOwner(input) &&
        isActiveOwner(before) &&
        ![...this.users.values()].some(
          (user) => user.id !== adminUserId && isActiveOwner(user)
        )
      ) {
        return { status: "last_active_owner" };
      }
      const now = new Date();
      const after: AdminUserRecord = {
        ...before,
        name: input.name ?? before.name,
        role: input.role ?? before.role,
        status: input.status ?? before.status,
        sessionVersion:
          input.status === "disabled"
            ? before.sessionVersion + 1
            : before.sessionVersion,
        updatedAt: now
      };
      if (
        after.name === before.name &&
        after.role === before.role &&
        after.status === before.status
      ) {
        return { status: "saved", user: before };
      }
      this.users.set(adminUserId, after);
      if (after.status === "disabled") {
        this.revokeTokens(
          (token) => token.adminUserId === adminUserId,
          now,
          "admin_user_disabled"
        );
      }
      await writer.record(audit({ before, after }));
      return { status: "saved", user: after };
    });
  }

  async deletePendingUser(
    adminUserId: string,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<DeletePendingAdminUserResult> {
    return this.auditedChange(adminUserId, async (writer) => {
      const user = this.users.get(adminUserId);
      if (!user) {
        return "not_found";
      }
      if (user.status !== "pending") {
        return "not_pending";
      }
      this.users.delete(adminUserId);
      await writer.record(audit(user));
      return "deleted";
    });
  }

  async setPassword(
    adminUserId: string,
    input: SetPasswordInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null> {
    return this.auditedChange(adminUserId, async (writer) => {
      const existing = this.users.get(adminUserId);
      if (
        !existing ||
        (input.verifiedPasswordHash !== undefined &&
          existing.passwordHash !== input.verifiedPasswordHash)
      ) {
        return null;
      }
      const user: AdminUserRecord = {
        ...existing,
        passwordHash: input.passwordHash,
        passwordUpdatedAt: input.updatedAt,
        sessionVersion: existing.sessionVersion + 1,
        updatedAt: input.updatedAt
      };
      this.users.set(adminUserId, user);
      this.revokeTokens(
        (token) => token.adminUserId === adminUserId,
        input.updatedAt,
        input.revokedReason
      );
      await writer.record(audit(user));
      return user;
    });
  }

  async startSession(
    adminUserId: string,
    verifiedPasswordHash: string,
    token: NewRefreshToken & { familyId: string },
    now: Date
  ): Promise<AdminUserRecord | null> {
    const existing = this.users.get(adminUserId);
    if (
      !existing ||
      existing.status !== "active" ||
      existing.passwordHash !== verifiedPasswordHash
    ) {
      return null;
    }
    const user = { ...existing, lastLoginAt: now, updatedAt: now };
    this.users.set(adminUserId, user);
    this.insertToken(adminUserId, token, now);
    return user;
  }

  async rotateRefreshToken(
    tokenHash: string,
    replacement: NewRefreshToken,
    now: Date
  ): Promise<RotateRefreshTokenResult> {
    const token = this.findToken(tokenHash);
    const user = token ? (this.users.get(token.adminUserId) ?? null) : null;
    const decision = decideRefresh(token, user, now);
    switch (decision.status) {
      case "not_found":
      case "superseded":
        return { status: decision.status };
      case "expired":
        this.revokeTokens(
          ({ id }) => id === decision.token.id,
          now,
          "refresh_token_expired"
        );
        return { status: decision.status };
      case "reused":
      case "user_inactive":
        this.revokeTokens(
          ({ familyId }) => familyId === decision.token.familyId,
          now,
          decision.status === "reused"
            ? "refresh_token_reuse"
            : "admin_user_inactive"
        );
        return { status: decision.status };
      case "rotate": {
        const { familyId } = decision.token;
        const created = this.insertToken(
          decision.user.id,
          { ...replacement, familyId },
          now
        );
        this.refreshTokens.set(decision.token.id, {
          ...decision.token,
          revokedAt: now,
          revokedReason: refreshTokenRotatedReason,
          replacedByTokenId: created.id
        });
        return { status: "rotated", user: decision.user };
      }
    }
  }

  async endSession(tokenHash: string, now: Date): Promise<void> {
    const token = this.findToken(tokenHash);
    if (token) {
      this.revokeTokens(
        ({ familyId }) => familyId === token.familyId,
        now,
        "logout"
      );
    }
  }

  async createAccessTokenRevocation(
    input: AccessTokenRevocationInput
  ): Promise<void> {
    this.revokedAccessTokens.set(input.tokenId, input);
  }

  async isAccessTokenRevoked(tokenId: string): Promise<boolean> {
    const revocation = this.revokedAccessTokens.get(tokenId);
    if (!revocation) {
      return false;
    }
    if (revocation.expiresAt.getTime() <= Date.now()) {
      this.revokedAccessTokens.delete(tokenId);
      return false;
    }
    return true;
  }

  // Like the Postgres transaction: the change's audit row is written only
  // once it succeeded, and a failed audit write undoes the change.
  private auditedChange<T>(
    adminUserId: string,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    const rollbacks = [
      rememberEntries(this.users, (_, id) => id === adminUserId),
      rememberEntries(
        this.refreshTokens,
        (token) => token.adminUserId === adminUserId
      )
    ];
    return withDeferredAudit(this.audit, change, () =>
      rollbacks.forEach((rollback) => rollback())
    );
  }

  private findToken(tokenHash: string): RefreshTokenRecord | null {
    return (
      [...this.refreshTokens.values()].find(
        (token) => token.tokenHash === tokenHash
      ) ?? null
    );
  }

  private insertToken(
    adminUserId: string,
    input: NewRefreshToken & { familyId: string },
    now: Date
  ): RefreshTokenRecord {
    const token: RefreshTokenRecord = {
      id: randomUUID(),
      adminUserId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      revokedReason: null,
      replacedByTokenId: null,
      createdAt: now
    };
    this.refreshTokens.set(token.id, token);
    return token;
  }

  private revokeTokens(
    which: (token: RefreshTokenRecord) => boolean,
    revokedAt: Date,
    revokedReason: string
  ) {
    for (const token of [...this.refreshTokens.values()]) {
      if (which(token) && token.revokedAt === null) {
        this.refreshTokens.set(token.id, { ...token, revokedAt, revokedReason });
      }
    }
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

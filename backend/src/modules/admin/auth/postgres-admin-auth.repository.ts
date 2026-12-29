import { and, eq, isNull, or, type SQL } from "drizzle-orm";

import type { AppDb, AppTransaction } from "../../../shared/db/client.js";
import {
  adminAccessTokenRevocations,
  adminRefreshTokens,
  adminUsers
} from "../../../shared/db/schema/admin.js";
import type { AuditLogBuilder } from "../../audit/audit.repository.js";
import { PostgresAuditRepository } from "../../audit/postgres-audit.repository.js";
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

export class PostgresAdminAuthRepository implements AdminAuthRepository {
  constructor(private readonly db: AppDb) {}

  async listUsers(): Promise<AdminUserRecord[]> {
    const rows = await this.db
      .select()
      .from(adminUsers)
      .orderBy(adminUsers.email);
    return rows.map(userFromRow);
  }

  async findUserByEmail(email: string): Promise<AdminUserRecord | null> {
    const [row] = await this.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.email, normalizeEmail(email)))
      .limit(1);
    return row ? userFromRow(row) : null;
  }

  async findUserById(id: string): Promise<AdminUserRecord | null> {
    const [row] = await this.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, id))
      .limit(1);
    return row ? userFromRow(row) : null;
  }

  async createUser(
    input: CreateAdminUserInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null> {
    const now = new Date();
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .insert(adminUsers)
        .values({
          email: normalizeEmail(input.email),
          name: input.name,
          role: input.role,
          ...storedStatus(input.status, now),
          passwordHash: input.passwordHash,
          passwordUpdatedAt: now,
          createdAt: now,
          updatedAt: now
        })
        .onConflictDoNothing({ target: adminUsers.email })
        .returning();
      if (!row) {
        return null;
      }
      const user = userFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(user));
      return user;
    });
  }

  async updateUser(
    adminUserId: string,
    input: UpdateAdminUserInput,
    audit: AuditLogBuilder<AdminUserChange>
  ): Promise<AdminUserUpdateResult> {
    return this.db.transaction(async (transaction) => {
      // A change that can take an owner away also locks the active owners,
      // so two owners cannot remove each other at once. Ordered by id, so
      // two such changes cannot deadlock.
      const ownerAtRisk = mayRemoveOwner(input);
      const locked = await transaction
        .select()
        .from(adminUsers)
        .where(
          ownerAtRisk
            ? or(
                eq(adminUsers.id, adminUserId),
                and(
                  eq(adminUsers.role, "owner"),
                  eq(adminUsers.status, "active")
                )
              )
            : eq(adminUsers.id, adminUserId)
        )
        .orderBy(adminUsers.id)
        .for("update");
      const existing = locked.find((row) => row.id === adminUserId);
      if (!existing) {
        return { status: "not_found" as const };
      }
      if (
        ownerAtRisk &&
        isActiveOwner(existing) &&
        !locked.some((row) => row.id !== adminUserId && isActiveOwner(row))
      ) {
        return { status: "last_active_owner" as const };
      }
      const before = userFromRow(existing);
      const changes = {
        name: input.name ?? before.name,
        role: input.role ?? before.role,
        status: input.status ?? before.status
      };
      if (
        changes.name === before.name &&
        changes.role === before.role &&
        changes.status === before.status
      ) {
        return { status: "saved" as const, user: before };
      }
      const now = new Date();
      const [row] = await transaction
        .update(adminUsers)
        .set({
          name: changes.name,
          role: changes.role,
          ...(input.status ? storedStatus(input.status, now) : {}),
          sessionVersion:
            input.status === "disabled"
              ? existing.sessionVersion + 1
              : existing.sessionVersion,
          updatedAt: now
        })
        .where(eq(adminUsers.id, adminUserId))
        .returning();
      if (!row) {
        throw new Error("Admin user update returned no row.");
      }
      if (row.status === "disabled") {
        await revokeTokens(
          transaction,
          eq(adminRefreshTokens.adminUserId, adminUserId),
          now,
          "admin_user_disabled"
        );
      }
      const after = userFromRow(row);
      await new PostgresAuditRepository(transaction).record(
        audit({ before, after })
      );
      return { status: "saved" as const, user: after };
    });
  }

  async deletePendingUser(
    adminUserId: string,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<DeletePendingAdminUserResult> {
    return this.db.transaction(async (transaction) => {
      const user = await lockUser(transaction, adminUserId);
      if (!user) {
        return "not_found" as const;
      }
      if (user.status !== "pending") {
        return "not_pending" as const;
      }
      await transaction
        .delete(adminUsers)
        .where(eq(adminUsers.id, adminUserId));
      await new PostgresAuditRepository(transaction).record(audit(user));
      return "deleted" as const;
    });
  }

  async setPassword(
    adminUserId: string,
    input: SetPasswordInput,
    audit: AuditLogBuilder<AdminUserRecord>
  ): Promise<AdminUserRecord | null> {
    return this.db.transaction(async (transaction) => {
      const existing = await lockUser(transaction, adminUserId);
      if (
        !existing ||
        (input.verifiedPasswordHash !== undefined &&
          existing.passwordHash !== input.verifiedPasswordHash)
      ) {
        return null;
      }
      const [row] = await transaction
        .update(adminUsers)
        .set({
          passwordHash: input.passwordHash,
          passwordUpdatedAt: input.updatedAt,
          sessionVersion: existing.sessionVersion + 1,
          updatedAt: input.updatedAt
        })
        .where(eq(adminUsers.id, adminUserId))
        .returning();
      if (!row) {
        throw new Error("Admin password update returned no row.");
      }
      await revokeTokens(
        transaction,
        eq(adminRefreshTokens.adminUserId, adminUserId),
        input.updatedAt,
        input.revokedReason
      );
      const user = userFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(user));
      return user;
    });
  }

  async startSession(
    adminUserId: string,
    verifiedPasswordHash: string,
    token: NewRefreshToken & { familyId: string },
    now: Date
  ): Promise<AdminUserRecord | null> {
    return this.db.transaction(async (transaction) => {
      const user = await lockUser(transaction, adminUserId);
      if (
        !user ||
        user.status !== "active" ||
        user.passwordHash !== verifiedPasswordHash
      ) {
        return null;
      }
      await transaction
        .update(adminUsers)
        .set({ lastLoginAt: now, updatedAt: now })
        .where(eq(adminUsers.id, adminUserId));
      await transaction
        .insert(adminRefreshTokens)
        .values({ ...token, adminUserId });
      return { ...user, lastLoginAt: now, updatedAt: now };
    });
  }

  async rotateRefreshToken(
    tokenHash: string,
    replacement: NewRefreshToken,
    now: Date
  ): Promise<RotateRefreshTokenResult> {
    return this.db.transaction(async (transaction) => {
      const { user, token } = await lockSession(transaction, tokenHash);
      const decision = decideRefresh(token, user, now);
      switch (decision.status) {
        case "not_found":
        case "superseded":
          return { status: decision.status };
        case "expired":
          await revokeTokens(
            transaction,
            eq(adminRefreshTokens.id, decision.token.id),
            now,
            "refresh_token_expired"
          );
          return { status: decision.status };
        case "reused":
        case "user_inactive":
          await revokeTokens(
            transaction,
            eq(adminRefreshTokens.familyId, decision.token.familyId),
            now,
            decision.status === "reused"
              ? "refresh_token_reuse"
              : "admin_user_inactive"
          );
          return { status: decision.status };
        case "rotate": {
          const [created] = await transaction
            .insert(adminRefreshTokens)
            .values({
              ...replacement,
              adminUserId: decision.user.id,
              familyId: decision.token.familyId
            })
            .returning({ id: adminRefreshTokens.id });
          if (!created) {
            throw new Error("Admin refresh token insert returned no row.");
          }
          await transaction
            .update(adminRefreshTokens)
            .set({
              revokedAt: now,
              revokedReason: refreshTokenRotatedReason,
              replacedByTokenId: created.id
            })
            .where(eq(adminRefreshTokens.id, decision.token.id));
          return { status: "rotated" as const, user: decision.user };
        }
      }
    });
  }

  async endSession(tokenHash: string, now: Date): Promise<void> {
    await this.db.transaction(async (transaction) => {
      const { token } = await lockSession(transaction, tokenHash);
      if (token) {
        await revokeTokens(
          transaction,
          eq(adminRefreshTokens.familyId, token.familyId),
          now,
          "logout"
        );
      }
    });
  }

  async createAccessTokenRevocation(
    input: AccessTokenRevocationInput
  ): Promise<void> {
    await this.db
      .insert(adminAccessTokenRevocations)
      .values({
        tokenId: input.tokenId,
        adminUserId: input.adminUserId,
        expiresAt: input.expiresAt,
        reason: input.reason
      })
      .onConflictDoNothing();
  }

  async isAccessTokenRevoked(tokenId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ tokenId: adminAccessTokenRevocations.tokenId })
      .from(adminAccessTokenRevocations)
      .where(eq(adminAccessTokenRevocations.tokenId, tokenId))
      .limit(1);
    return Boolean(row);
  }
}

async function lockUser(
  transaction: AppTransaction,
  adminUserId: string
): Promise<AdminUserRecord | null> {
  const [row] = await transaction
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, adminUserId))
    .for("update");
  return row ? userFromRow(row) : null;
}

/**
 * The token and its admin, locked in the order every account change uses:
 * the admin, then the token. A token never moves to another admin, so its
 * owner can be read before the lock.
 */
async function lockSession(transaction: AppTransaction, tokenHash: string) {
  const byHash = eq(adminRefreshTokens.tokenHash, tokenHash);
  const [found] = await transaction
    .select({ adminUserId: adminRefreshTokens.adminUserId })
    .from(adminRefreshTokens)
    .where(byHash);
  if (!found) {
    return { user: null, token: null };
  }
  const user = await lockUser(transaction, found.adminUserId);
  const [row] = await transaction
    .select()
    .from(adminRefreshTokens)
    .where(byHash)
    .for("update");
  return { user, token: row ? refreshTokenFromRow(row) : null };
}

async function revokeTokens(
  transaction: AppTransaction,
  which: SQL,
  revokedAt: Date,
  revokedReason: string
): Promise<void> {
  await transaction
    .update(adminRefreshTokens)
    .set({ revokedAt, revokedReason })
    .where(and(which, isNull(adminRefreshTokens.revokedAt)));
}

type AdminUserRow = typeof adminUsers.$inferSelect;
type RefreshTokenRow = typeof adminRefreshTokens.$inferSelect;

function storedStatus(status: AdminUserRecord["status"], now: Date) {
  return status === "pending"
    ? { status: "disabled" as const, approvalRequestedAt: now }
    : { status, approvalRequestedAt: null };
}

function userFromRow(row: AdminUserRow): AdminUserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status:
      row.status === "disabled" && row.approvalRequestedAt
        ? "pending"
        : row.status,
    passwordHash: row.passwordHash,
    passwordUpdatedAt: row.passwordUpdatedAt,
    sessionVersion: row.sessionVersion,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function refreshTokenFromRow(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    adminUserId: row.adminUserId,
    tokenHash: row.tokenHash,
    familyId: row.familyId,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    revokedReason: row.revokedReason,
    replacedByTokenId: row.replacedByTokenId,
    createdAt: row.createdAt
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

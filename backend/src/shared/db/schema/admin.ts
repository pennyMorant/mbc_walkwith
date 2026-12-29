import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const adminRoles = [
  "owner",
  "admin",
  "pastor",
  "content_editor",
  "finance",
  "viewer"
] as const;

const adminUserStatuses = ["active", "disabled"] as const;

export const adminUsers = pgTable(
  "admin_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    role: text("role", { enum: adminRoles }).notNull().default("viewer"),
    status: text("status", { enum: adminUserStatuses })
      .notNull()
      .default("active"),
    // Set with status "disabled" while a registration waits for an owner: the
    // account is then "pending" to the program, and one that does not know
    // this column still sees an account that cannot sign in.
    approvalRequestedAt: timestamp("approval_requested_at", {
      withTimezone: true
    }),
    passwordHash: text("password_hash").notNull(),
    passwordUpdatedAt: timestamp("password_updated_at", {
      withTimezone: true
    }),
    // Raised to end the account's access tokens at once: a new password, or
    // the account disabled. A token names the version it was signed for.
    sessionVersion: integer("session_version").notNull().default(1),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    roleIdx: index("idx_admin_users_role").on(table.role)
  })
);

export const adminRefreshTokens = pgTable(
  "admin_refresh_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    familyId: uuid("family_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedReason: text("revoked_reason"),
    replacedByTokenId: uuid("replaced_by_token_id"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    adminUserIdx: index("idx_admin_refresh_tokens_admin_user").on(
      table.adminUserId
    ),
    familyIdx: index("idx_admin_refresh_tokens_family").on(table.familyId),
    expiresAtIdx: index("idx_admin_refresh_tokens_expires_at").on(
      table.expiresAt
    )
  })
);

export const adminAccessTokenRevocations = pgTable(
  "admin_access_token_revocations",
  {
    tokenId: text("token_id").primaryKey(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    adminUserIdx: index("idx_admin_access_revocations_admin_user").on(
      table.adminUserId
    ),
    expiresAtIdx: index("idx_admin_access_revocations_expires_at").on(
      table.expiresAt
    )
  })
);

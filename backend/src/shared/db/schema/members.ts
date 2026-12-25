import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    // The email its owner proved to receive mail at: a code sent there, or
    // Google or Apple. Null, or another than `email` after an admin changed
    // it, when nobody proved the current one.
    verifiedEmail: text("verified_email"),
    displayName: text("display_name").notNull(),
    phone: text("phone"),
    passwordHash: text("password_hash"),
    passwordUpdatedAt: timestamp("password_updated_at", {
      withTimezone: true
    }),
    role: text("role").notNull().default("member"),
    status: text("status", {
      enum: ["active", "pending", "inactive", "blocked"]
    })
      .notNull()
      .default("active"),
    // A member an admin added: the form submission's id and the hash of the
    // member it asked for, so a retry returns this member and the same id
    // with another member is refused. Null for members created otherwise.
    clientRequestId: uuid("client_request_id"),
    clientRequestHash: text("client_request_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    updatedIdx: index("idx_users_updated").on(
      table.updatedAt,
      table.id
    ),
    emailIdx: index("idx_users_email").on(table.email),
    statusIdx: index("idx_users_status").on(table.status),
    clientRequestIdx: uniqueIndex("uq_users_client_request").on(
      table.clientRequestId
    ),
    clientRequestCheck: check(
      "users_client_request_check",
      sql`(${table.clientRequestId} is null) = (${table.clientRequestHash} is null)`
    )
  })
);

export const memberExternalIdentities = pgTable(
  "member_external_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: ["google", "apple"] }).notNull(),
    providerSubject: text("provider_subject").notNull(),
    email: text("email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    providerSubjectIdx: uniqueIndex(
      "uq_member_external_identities_provider_subject"
    ).on(table.provider, table.providerSubject),
    userProviderIdx: uniqueIndex(
      "uq_member_external_identities_user_provider"
    ).on(table.userId, table.provider),
    userIdx: index("idx_member_external_identities_user").on(table.userId)
  })
);

export const memberProfiles = pgTable(
  "member_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    address: text("address"),
    faithStartYear: integer("faith_start_year"),
    baptizedYear: integer("baptized_year"),
    joinedChurchAt: timestamp("joined_church_at", { withTimezone: true }),
    emergencyContactName: text("emergency_contact_name"),
    emergencyContactPhone: text("emergency_contact_phone"),
    appLocale: text("app_locale").notNull().default("en"),
    fellowshipGroupId: text("fellowship_group_id"),
    notificationSettings: jsonb("notification_settings").notNull().default({})
  },
  (table) => ({
    userIdx: uniqueIndex("idx_member_profiles_user").on(table.userId),
    groupIdx: index("idx_member_profiles_group").on(table.fellowshipGroupId)
  })
);

export const memberLoginCodes = pgTable(
  "member_login_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    purpose: text("purpose").notNull().default("registration_email_verification"),
    displayName: text("display_name"),
    passwordHash: text("password_hash"),
    codeHash: text("code_hash").notNull(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    emailIdx: index("idx_member_login_codes_email").on(table.email),
    expiresAtIdx: index("idx_member_login_codes_expires_at").on(
      table.expiresAt
    )
  })
);

export const memberSessions = pgTable(
  "member_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenId: text("token_id").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    userIdx: index("idx_member_sessions_user").on(table.userId),
    tokenIdx: index("idx_member_sessions_token").on(table.tokenId),
    expiresAtIdx: index("idx_member_sessions_expires_at").on(table.expiresAt)
  })
);

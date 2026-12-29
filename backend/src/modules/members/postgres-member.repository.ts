import {
  memberNotificationSettingsSchema,
  type MemberListItem,
  type MemberListQuery,
  type MemberNotificationSettings,
  type MemberProfile,
  type MemberRole,
  type MemberStatus
} from "@mbc/api-contracts";
import { supportedLocales, type SupportedLocale } from "@mbc/shared-types";
import { and, desc, eq, inArray, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type {
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { memberProfiles, users } from "../../shared/db/schema/members.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  MemberEmailConflictRepositoryError,
  type MemberCreateInput,
  type MemberUpdateInput,
  type MemberRepository,
  type MemberUpdateAttempt
} from "./member.repository.js";
import { nextMemberUpdatedAt } from "./member_updated_at.js";
import { isPostgresMemberEmailConflict } from "./postgres_member_errors.js";

export class PostgresMemberRepository implements MemberRepository {
  // A transaction makes the writes part of the caller's change.
  constructor(private readonly db: AppDbOrTransaction) {}

  async list(query: MemberListQuery): Promise<ListPage<MemberListItem>> {
    const filters = [
      query.status ? eq(users.status, query.status) : undefined,
      query.fellowshipGroupId
        ? eq(memberProfiles.fellowshipGroupId, query.fellowshipGroupId)
        : undefined,
      query.query
        ? or(
            containsText(users.email, query.query),
            containsText(users.displayName, query.query),
            containsText(users.phone, query.query)
          )
        : undefined,
      afterListCursor(
        users.updatedAt,
        users.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        status: users.status,
        role: users.role,
        appLocale: memberProfiles.appLocale,
        fellowshipGroupId: memberProfiles.fellowshipGroupId,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt
      })
      .from(users)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(users.updatedAt), desc(users.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      (row) => ({
        id: row.id,
        email: row.email,
        displayName: row.displayName,
        status: row.status,
        roles: parseRoles(row.role),
        appLocale: parseLocale(row.appLocale),
        fellowshipGroupId: row.fellowshipGroupId,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString()
      })
    );
  }

  async getById(id: string): Promise<MemberProfile | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(eq(users.id, id))
      .limit(1);
    return row ? memberFromJoinedRow(row) : null;
  }

  countByStatus(status: MemberStatus) {
    return this.db.$count(users, eq(users.status, status));
  }

  async listNotificationEligibleIds(
    preference: keyof MemberNotificationSettings,
    userIds?: string[]
  ): Promise<string[]> {
    if (userIds?.length === 0) {
      return [];
    }
    const rows = await this.db
      .select({
        id: users.id,
        notificationSettings: memberProfiles.notificationSettings
      })
      .from(users)
      .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(
        and(
          eq(users.status, "active"),
          userIds ? inArray(users.id, userIds) : undefined
        )
      );
    return rows
      .filter(
        (row) => normalizeNotifications(row.notificationSettings)[preference]
      )
      .map((row) => row.id);
  }

  async getByEmail(email: string): Promise<MemberProfile | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return row ? memberFromJoinedRow(row) : null;
  }

  async create(
    input: MemberCreateInput,
    audit?: AuditLogBuilder<MemberProfile>
  ): Promise<MemberProfile> {
    return withMemberEmailConflict(input, () =>
      this.db.transaction(async (transaction) => {
        const member = await insertMember(transaction, input);
        if (audit) {
          await new PostgresAuditRepository(transaction).record(audit(member));
        }
        return member;
      })
    );
  }

  async createForClientRequest(
    input: MemberCreateInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<MemberProfile>
  ): Promise<ClientRequestResult<MemberProfile>> {
    return withMemberEmailConflict(input, () =>
      this.db.transaction(async (transaction) => {
        await lockClientRequest(transaction, "member.create", clientRequest.id);
        const [earlier] = await transaction
          .select()
          .from(users)
          .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
          .where(eq(users.clientRequestId, clientRequest.id))
          .limit(1);
        if (earlier?.users.clientRequestHash) {
          return {
            status: "earlier" as const,
            value: memberFromJoinedRow(earlier),
            requestHash: earlier.users.clientRequestHash
          };
        }
        const member = await insertMember(transaction, input, clientRequest);
        await new PostgresAuditRepository(transaction).record(audit(member));
        return { status: "created" as const, value: member };
      })
    );
  }

  async update(
    id: string,
    input: MemberUpdateInput,
    audit?: AuditLogBuilder<MemberUpdateAttempt>,
    whileStatus?: MemberStatus
  ): Promise<MemberProfile | null> {
    try {
      return await this.db.transaction(async (transaction) => {
        // Every update of a member, its profile included, first locks the
        // member's users row. The member is read after the lock, in a new
        // statement: one that waited for the lock would still see the
        // profile as it was before the update that held it.
        const [locked] = await transaction
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, id))
          .for("update");
        if (!locked) {
          return null;
        }
        const [lockedRow] = await transaction
          .select()
          .from(users)
          .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
          .where(eq(users.id, id));
        if (!lockedRow) {
          return null;
        }
        const existing = memberFromJoinedRow(lockedRow);
        if (whileStatus && existing.status !== whileStatus) {
          return null;
        }
        const updatedAt = nextMemberUpdatedAt(lockedRow.users.updatedAt);
        const [userRow] = await transaction
          .update(users)
          .set({
            email: input.email
              ? input.email.trim().toLowerCase()
              : existing.email,
            displayName: input.displayName ?? existing.displayName,
            phone: input.phone === undefined ? existing.phone : input.phone,
            role: input.roles
              ? input.roles.join(",")
              : existing.roles.join(","),
            status: input.status ?? existing.status,
            updatedAt
          })
          .where(eq(users.id, id))
          .returning();
        if (!userRow) {
          return null;
        }

        const profile = mergedProfileValues(id, existing, input);
        const [profileRow] = await transaction
          .insert(memberProfiles)
          .values(profile)
          .onConflictDoUpdate({
            target: memberProfiles.userId,
            set: profile
          })
          .returning();
        if (!profileRow) {
          throw new Error("Failed to update member profile.");
        }
        const updated = memberFromRows(userRow, profileRow);
        if (audit) {
          await new PostgresAuditRepository(transaction).record(
            audit({ before: existing, after: updated })
          );
        }
        return updated;
      });
    } catch (error) {
      if (input.email && isPostgresMemberEmailConflict(error)) {
        throw new MemberEmailConflictRepositoryError(input.email);
      }
      throw error;
    }
  }
}

type UserRow = typeof users.$inferSelect;
type MemberProfileRow = typeof memberProfiles.$inferSelect;
type JoinedMemberRow = {
  users: UserRow;
  member_profiles: MemberProfileRow | null;
};

function memberFromJoinedRow(row: JoinedMemberRow): MemberProfile {
  return memberFromRows(row.users, row.member_profiles);
}

function memberFromRows(
  user: UserRow,
  profile: MemberProfileRow | null
): MemberProfile {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    phone: user.phone,
    address: profile?.address ?? null,
    faithStartYear: profile?.faithStartYear ?? null,
    baptizedYear: profile?.baptizedYear ?? null,
    joinedChurchAt: dateToIsoDate(profile?.joinedChurchAt),
    emergencyContactName: profile?.emergencyContactName ?? null,
    emergencyContactPhone: profile?.emergencyContactPhone ?? null,
    status: user.status,
    roles: parseRoles(user.role),
    appLocale: parseLocale(profile?.appLocale),
    fellowshipGroupId: profile?.fellowshipGroupId ?? null,
    notificationSettings: normalizeNotifications(profile?.notificationSettings),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  };
}

function parseRoles(value: string): MemberRole[] {
  const roles = value
    .split(",")
    .map((role) => role.trim())
    .filter((role): role is MemberRole =>
      ["member", "leader", "pastor"].includes(role)
    );
  return roles.length > 0 ? roles : ["member"];
}

function parseLocale(value: string | null | undefined): SupportedLocale {
  return supportedLocales.includes(value as SupportedLocale)
    ? (value as SupportedLocale)
    : "en";
}

function normalizeNotifications(
  settings: unknown
): MemberNotificationSettings {
  return memberNotificationSettingsSchema.parse(settings ?? {});
}

async function insertMember(
  transaction: AppTransaction,
  input: MemberCreateInput,
  clientRequest?: ClientRequest
): Promise<MemberProfile> {
  const [userRow] = await transaction
    .insert(users)
    .values({
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      phone: input.phone ?? null,
      role: (input.roles ?? ["member"]).join(","),
      status: input.status ?? "active",
      clientRequestId: clientRequest?.id ?? null,
      clientRequestHash: clientRequest?.requestHash ?? null,
      updatedAt: new Date()
    })
    .returning();
  if (!userRow) {
    throw new Error("Failed to create member.");
  }
  const [profileRow] = await transaction
    .insert(memberProfiles)
    .values(profileValues(userRow.id, input))
    .returning();
  if (!profileRow) {
    throw new Error("Failed to create member profile.");
  }
  return memberFromRows(userRow, profileRow);
}

/** Runs a create, reporting a taken email as the repository's conflict. */
async function withMemberEmailConflict<T>(
  input: MemberCreateInput,
  create: () => Promise<T>
): Promise<T> {
  try {
    return await create();
  } catch (error) {
    if (isPostgresMemberEmailConflict(error)) {
      throw new MemberEmailConflictRepositoryError(input.email);
    }
    throw error;
  }
}

function profileValues(userId: string, input: MemberCreateInput) {
  return {
    userId,
    address: input.address ?? null,
    faithStartYear: input.faithStartYear ?? null,
    baptizedYear: input.baptizedYear ?? null,
    joinedChurchAt: dateFromIso(input.joinedChurchAt),
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
    appLocale: input.appLocale ?? "en",
    fellowshipGroupId: input.fellowshipGroupId ?? null,
    notificationSettings: normalizeNotifications(input.notificationSettings)
  };
}

function mergedProfileValues(
  userId: string,
  existing: MemberProfile,
  input: MemberUpdateInput
) {
  return {
    userId,
    address: input.address === undefined ? existing.address : input.address,
    faithStartYear:
      input.faithStartYear === undefined
        ? existing.faithStartYear
        : input.faithStartYear,
    baptizedYear:
      input.baptizedYear === undefined
        ? existing.baptizedYear
        : input.baptizedYear,
    joinedChurchAt:
      input.joinedChurchAt === undefined
        ? dateFromIso(existing.joinedChurchAt)
        : dateFromIso(input.joinedChurchAt),
    emergencyContactName:
      input.emergencyContactName === undefined
        ? existing.emergencyContactName
        : input.emergencyContactName,
    emergencyContactPhone:
      input.emergencyContactPhone === undefined
        ? existing.emergencyContactPhone
        : input.emergencyContactPhone,
    appLocale: input.appLocale ?? existing.appLocale,
    fellowshipGroupId:
      input.fellowshipGroupId === undefined
        ? existing.fellowshipGroupId
        : input.fellowshipGroupId,
    notificationSettings: input.notificationSettings
      ? normalizeNotifications(input.notificationSettings)
      : existing.notificationSettings
  };
}

function dateFromIso(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function dateToIsoDate(value: Date | null | undefined): string | null {
  return value?.toISOString().slice(0, 10) ?? null;
}

import type {
  MemberNotificationSettings,
  MemberPushDevice
} from "@mbc/api-contracts";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { memberProfiles, users } from "../../shared/db/schema/members.js";
import { memberDeviceTokens } from "../../shared/db/schema/notifications.js";
import type {
  NotificationPreferenceKey,
  PushDeliveryTarget,
  PushTargetQuery,
  PushRepository,
  UpsertGuestPushDeviceInput,
  UpsertMemberPushDeviceInput
} from "./push.repository.js";
import { isPostgresPushDeviceConflict } from "./postgres_notification_errors.js";
import { keepsGuestDevice } from "./push_device_unlinking.js";

export class PostgresPushRepository implements PushRepository {
  // A transaction reads as the caller's change does (the notification outbox).
  constructor(private readonly db: AppDbOrTransaction) {}

  async upsertMemberDevice(
    input: UpsertMemberPushDeviceInput
  ): Promise<MemberPushDevice> {
    return this.upsertDevice({ ...input, userId: input.userId });
  }

  async upsertGuestDevice(
    input: UpsertGuestPushDeviceInput
  ): Promise<MemberPushDevice> {
    return this.upsertDevice({ ...input, userId: null });
  }

  private async upsertDevice(
    input: UpsertGuestPushDeviceInput & { userId: string | null },
    canRetryConflict = true
  ): Promise<MemberPushDevice> {
    try {
      return await this.persistDevice(input);
    } catch (error) {
      if (canRetryConflict && isPostgresPushDeviceConflict(error)) {
        return this.upsertDevice(input, false);
      }
      throw error;
    }
  }

  /**
   * One row for the push token and for the user's installation. A device
   * that got a new token while signed out has two: the user's own earlier
   * one and the one its token was registered on since. The user's own is
   * kept and the other removed. Registrations of one installation run one
   * after another: each can want the push token the other is writing. The
   * wait comes before the member is locked, so it keeps no password reset
   * waiting. The member is locked before the rows, as by a password reset
   * that unlinks their devices, and the rows in id order; a sign-out or a
   * token cleanup locks one row only.
   */
  private persistDevice(
    input: UpsertGuestPushDeviceInput & { userId: string | null }
  ): Promise<MemberPushDevice> {
    return this.db.transaction(async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`push_installation:${input.installationId}`}))`
      );
      if (input.userId !== null) {
        await transaction
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, input.userId))
          .for("key share");
      }
      const now = new Date();
      const values = {
        userId: input.userId,
        installationId: input.installationId,
        platform: input.platform,
        provider: input.provider,
        pushToken: input.pushToken,
        permissionStatus: input.permissionStatus,
        locale: input.locale,
        appVersion: input.appVersion,
        lastSeenAt: now,
        updatedAt: now,
        revokedAt: null
      };
      const rows = await transaction
        .select()
        .from(memberDeviceTokens)
        .where(
          or(
            eq(memberDeviceTokens.pushToken, input.pushToken),
            and(
              eq(memberDeviceTokens.installationId, input.installationId),
              input.userId === null
                ? isNull(memberDeviceTokens.userId)
                : eq(memberDeviceTokens.userId, input.userId)
            )
          )
        )
        .orderBy(memberDeviceTokens.id)
        .for("update");
      const kept =
        rows.find(
          (row) =>
            row.userId === input.userId &&
            row.installationId === input.installationId
        ) ?? rows[0];
      const replaced = rows.filter((row) => row !== kept).map((row) => row.id);
      if (replaced.length > 0) {
        await transaction
          .delete(memberDeviceTokens)
          .where(inArray(memberDeviceTokens.id, replaced));
      }
      const [device] = kept
        ? await transaction
            .update(memberDeviceTokens)
            .set(values)
            .where(eq(memberDeviceTokens.id, kept.id))
            .returning()
        : await transaction
            .insert(memberDeviceTokens)
            .values(values)
            .returning();
      if (!device) {
        throw new Error("Failed to register member push device.");
      }
      return pushDeviceFromRow(device);
    });
  }

  async revokeMemberDevice(
    userId: string,
    installationId: string
  ): Promise<boolean> {
    const updated = await this.db
      .update(memberDeviceTokens)
      .set({
        revokedAt: new Date(),
        updatedAt: new Date()
      })
      .where(
        and(
          eq(memberDeviceTokens.userId, userId),
          eq(memberDeviceTokens.installationId, installationId),
          isNull(memberDeviceTokens.revokedAt)
        )
      )
      .returning({ id: memberDeviceTokens.id });
    return updated.length > 0;
  }

  /**
   * Part of the caller's transaction, which has locked the member. When a
   * guest registers one of the installations in between, the devices are
   * deleted instead, so no registration can make the caller's change fail.
   */
  async unlinkMemberDevices(userId: string): Promise<void> {
    try {
      await this.unlinkDevices(userId);
    } catch (error) {
      if (!isPostgresPushDeviceConflict(error)) {
        throw error;
      }
      await this.db
        .delete(memberDeviceTokens)
        .where(eq(memberDeviceTokens.userId, userId));
    }
  }

  private unlinkDevices(userId: string): Promise<void> {
    return this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select()
        .from(memberDeviceTokens)
        .where(
          or(
            eq(memberDeviceTokens.userId, userId),
            and(
              isNull(memberDeviceTokens.userId),
              inArray(
                memberDeviceTokens.installationId,
                transaction
                  .select({ id: memberDeviceTokens.installationId })
                  .from(memberDeviceTokens)
                  .where(eq(memberDeviceTokens.userId, userId))
              )
            )
          )
        )
        .orderBy(memberDeviceTokens.id)
        .for("update");
      const unlinked: string[] = [];
      const replaced: string[] = [];
      for (const device of rows.filter((row) => row.userId === userId)) {
        const guest = rows.find(
          (row) =>
            row.userId === null && row.installationId === device.installationId
        );
        if (keepsGuestDevice(device, guest)) {
          replaced.push(device.id);
          continue;
        }
        unlinked.push(device.id);
        if (guest) {
          replaced.push(guest.id);
        }
      }
      await transaction
        .delete(memberDeviceTokens)
        .where(inArray(memberDeviceTokens.id, replaced));
      await transaction
        .update(memberDeviceTokens)
        .set({ userId: null, updatedAt: new Date() })
        .where(inArray(memberDeviceTokens.id, unlinked));
    });
  }

  async revokeGuestDevice(installationId: string): Promise<boolean> {
    const updated = await this.db
      .update(memberDeviceTokens)
      .set({
        revokedAt: new Date(),
        updatedAt: new Date()
      })
      .where(
        and(
          isNull(memberDeviceTokens.userId),
          eq(memberDeviceTokens.installationId, installationId),
          isNull(memberDeviceTokens.revokedAt)
        )
      )
      .returning({ id: memberDeviceTokens.id });
    return updated.length > 0;
  }

  async revokeMemberDeviceByToken(pushToken: string): Promise<boolean> {
    const updated = await this.db
      .update(memberDeviceTokens)
      .set({
        revokedAt: new Date(),
        updatedAt: new Date()
      })
      .where(
        and(
          eq(memberDeviceTokens.pushToken, pushToken),
          isNull(memberDeviceTokens.revokedAt)
        )
      )
      .returning({ id: memberDeviceTokens.id });
    return updated.length > 0;
  }

  async listActiveTargets(query: PushTargetQuery): Promise<PushDeliveryTarget[]> {
    const rows = await this.db
      .select()
      .from(memberDeviceTokens)
      .leftJoin(users, eq(users.id, memberDeviceTokens.userId))
      .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(isNull(memberDeviceTokens.revokedAt));

    return dedupeTargetsByPushToken(
      rows
        .filter((row) => row.member_device_tokens.permissionStatus !== "denied")
        .map((row) => {
          const token = row.member_device_tokens;
          if (token.userId === null) {
            if (query.audience !== "public") {
              return null;
            }
            return {
              device: pushDeviceFromRow(token),
              userId: null,
              audience: "guest"
            } satisfies PushDeliveryTarget;
          }
          if (
            query.audience === "member_specific" &&
            !query.userIds?.includes(token.userId)
          ) {
            return null;
          }
          if (!row.users || row.users.status !== "active") {
            return null;
          }
          if (
            query.preference &&
            !isPreferenceEnabled(
              row.member_profiles?.notificationSettings,
              query.preference
            )
          ) {
            return null;
          }
          return {
            device: pushDeviceFromRow(token),
            userId: token.userId,
            audience: "member"
          } satisfies PushDeliveryTarget;
        })
        .filter((target) => target !== null)
    );
  }
}

type MemberDeviceTokenRow = typeof memberDeviceTokens.$inferSelect;

function pushDeviceFromRow(row: MemberDeviceTokenRow): MemberPushDevice {
  return {
    id: row.id,
    installationId: row.installationId,
    platform: row.platform,
    provider: row.provider,
    pushToken: row.pushToken,
    permissionStatus: row.permissionStatus,
    locale: row.locale,
    appVersion: row.appVersion,
    lastSeenAt: row.lastSeenAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null
  };
}

function isPreferenceEnabled(
  settings: unknown,
  preference: NotificationPreferenceKey
) {
  if (settings == null || typeof settings !== "object") {
    return false;
  }
  return (
    (settings as Partial<MemberNotificationSettings>)[preference] === true
  );
}

function dedupeTargetsByPushToken(targets: PushDeliveryTarget[]) {
  const seen = new Set<string>();
  return targets.filter((target) => {
    if (seen.has(target.device.pushToken)) {
      return false;
    }
    seen.add(target.device.pushToken);
    return true;
  });
}

import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import type { AppTransaction } from "../../../shared/db/client.js";
import { careRequests } from "../../../shared/db/schema/care.js";
import { courseEnrollments } from "../../../shared/db/schema/courses.js";
import { givingTransactions } from "../../../shared/db/schema/giving.js";
import {
  groupApplications,
  groupAttendanceRecords,
  groupMemberships
} from "../../../shared/db/schema/groups.js";
import {
  eventRegistrations,
  lifePostReads
} from "../../../shared/db/schema/life.js";
import { memberLoginCodes, users } from "../../../shared/db/schema/members.js";
import { newcomerProfiles } from "../../../shared/db/schema/newcomers.js";
import {
  memberNotificationItems,
  notificationDeliveryTasks,
  notificationMessages
} from "../../../shared/db/schema/notifications.js";
import { prayerRequests } from "../../../shared/db/schema/prayer.js";
import { readingPlanAssignments } from "../../../shared/db/schema/reading_plans.js";
import { sermonDiscussionResponses } from "../../../shared/db/schema/sermon_discussion_guides.js";
import { sermonPlaybackProgress } from "../../../shared/db/schema/sermons.js";
import {
  servingAssignments,
  servingAvailabilityRecords,
  servingCheckIns
} from "../../../shared/db/schema/serving.js";
import { endDirectoryLinkOf } from "../../church-directory/postgres_church_directory.repository.js";
import { givenByMember } from "../../giving/postgres_giving_queries.js";

/**
 * The rows that are about a member and name them by an id without a foreign
 * key. What has one goes with the `users` row: sign-ins, profile, sessions,
 * devices, notifications and verse notes.
 */
export const memberRows: Array<[PgTable, PgColumn]> = [
  [careRequests, careRequests.userId],
  [courseEnrollments, courseEnrollments.userId],
  [eventRegistrations, eventRegistrations.userId],
  [groupApplications, groupApplications.userId],
  [groupAttendanceRecords, groupAttendanceRecords.memberUserId],
  [groupMemberships, groupMemberships.userId],
  [lifePostReads, lifePostReads.userId],
  [newcomerProfiles, newcomerProfiles.linkedMemberUserId],
  [prayerRequests, prayerRequests.authorUserId],
  [readingPlanAssignments, readingPlanAssignments.userId],
  [sermonDiscussionResponses, sermonDiscussionResponses.userId],
  [sermonPlaybackProgress, sermonPlaybackProgress.userId],
  [servingCheckIns, servingCheckIns.userId],
  [servingAssignments, servingAssignments.userId],
  [servingAvailabilityRecords, servingAvailabilityRecords.userId]
];

/**
 * Deletes the member and everything about them, except gifts and annual
 * statements, which the church must keep for its books and tax records. Their
 * entry in the church's own directory loses the account and is hidden.
 * Returns whether there was such a member.
 */
export async function deleteMemberAccount(
  transaction: AppTransaction,
  memberId: string
): Promise<boolean> {
  const [member] = await transaction
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, memberId))
    .for("update");
  if (!member) {
    return false;
  }
  // Website gifts are the member's by their email, which goes with the
  // account: the id keeps their annual statements adding up.
  await transaction
    .update(givingTransactions)
    .set({ userId: memberId })
    .where(givenByMember(memberId));
  await endDirectoryLinkOf(transaction, memberId);
  for (const [table, column] of memberRows) {
    await transaction.delete(table).where(eq(column, memberId));
  }
  await deleteOwnNotifications(transaction, memberId);
  await transaction
    .delete(memberLoginCodes)
    .where(eq(memberLoginCodes.email, member.email));
  await transaction.delete(users).where(eq(users.id, memberId));
  return true;
}

/** The texts of notifications that went to this member alone. */
async function deleteOwnNotifications(
  transaction: AppTransaction,
  memberId: string
) {
  const onlyTheirs = transaction
    .select({ id: notificationMessages.id })
    .from(notificationMessages)
    .where(
      and(
        eq(notificationMessages.audience, "member_specific"),
        inArray(
          notificationMessages.id,
          transaction
            .select({ id: memberNotificationItems.messageId })
            .from(memberNotificationItems)
            .where(eq(memberNotificationItems.userId, memberId))
        ),
        sql`not exists (
          select 1 from ${memberNotificationItems} other
          where other.message_id = ${notificationMessages.id}
            and other.user_id <> ${memberId}
        )`
      )
    );
  await transaction
    .delete(notificationDeliveryTasks)
    .where(inArray(notificationDeliveryTasks.messageId, onlyTheirs));
  await transaction
    .delete(notificationMessages)
    .where(inArray(notificationMessages.id, onlyTheirs));
}

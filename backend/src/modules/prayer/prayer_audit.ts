import type { AdminPrayerRequest } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { PrayerModerationChange } from "./prayer.repository.js";

export type PrayerModerationAction =
  | "prayer_request.moderate"
  | "prayer_request.approve"
  | "prayer_request.hide"
  | "prayer_request.archive";

/**
 * The audit rows of prayer changes. The repository writes each in the
 * change's transaction, so it commits or rolls back with the change.
 * Rows hold lengths and presence, never the prayer's title, body,
 * submitter name or email, or the moderation note.
 */
export function prayerCreateAudit(
  actorUserId: string | null,
  prayerRequest: AdminPrayerRequest
): AuditLogInput {
  return {
    actorUserId,
    action: "prayer_request.create",
    resourceType: "prayer_request",
    resourceId: prayerRequest.id,
    afterJson: {
      id: prayerRequest.id,
      authorUserId: prayerRequest.authorUserId,
      visibility: prayerRequest.visibility,
      status: prayerRequest.status,
      groupId: prayerRequest.groupId,
      hasBody: prayerRequest.body.length > 0,
      bodyLength: prayerRequest.body.length,
      hasSubmitterName: prayerRequest.submitterName.trim().length > 0,
      submitterNameLength: prayerRequest.submitterName.length,
      hasSubmitterEmail: Boolean(prayerRequest.submitterEmail),
      createdAt: prayerRequest.createdAt
    }
  };
}

/**
 * A moderation change, before and after. An approval also records whether
 * it asked for the prayer update push (prayerApprovalNotification); how the
 * push went is the notification delivery task's record, not this row's.
 */
export function prayerModerationAudit(
  action: PrayerModerationAction,
  adminUserId: string | null,
  { before, after }: PrayerModerationChange,
  notification?: unknown
): AuditLogInput {
  return {
    actorUserId: adminUserId,
    action,
    resourceType: "prayer_request",
    resourceId: after.id,
    beforeJson: prayerAuditSnapshot(before),
    afterJson:
      notification === undefined
        ? prayerAuditSnapshot(after)
        : { ...prayerAuditSnapshot(after), notification }
  };
}

export function prayerDeleteAudit(
  adminUserId: string | null,
  deleted: AdminPrayerRequest
): AuditLogInput {
  return {
    actorUserId: adminUserId,
    action: "prayer_request.delete",
    resourceType: "prayer_request",
    resourceId: deleted.id,
    beforeJson: prayerAuditSnapshot(deleted)
  };
}

function prayerAuditSnapshot(request: AdminPrayerRequest) {
  return {
    id: request.id,
    visibility: request.visibility,
    status: request.status,
    groupId: request.groupId,
    hasBody: request.body.length > 0,
    bodyLength: request.body.length,
    hasSubmitterName: request.submitterName.trim().length > 0,
    submitterNameLength: request.submitterName.length,
    hasSubmitterEmail: Boolean(request.submitterEmail),
    hasModerationNote: request.moderationNote.trim().length > 0,
    moderationNoteLength: request.moderationNote.length,
    moderatedAt: request.moderatedAt,
    moderatedByAdminUserId: request.moderatedByAdminUserId,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt
  };
}

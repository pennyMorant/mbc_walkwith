import type {
  AdminPrayerRequest,
  AdminPrayerRequestApproveRequest,
  AdminPrayerRequestUpdateRequest,
  MemberPrayerRequestListQuery,
  MemberSharedPrayerRequestListQuery,
  PrayerRequestCreateRequest,
  PrayerRequestListQuery,
  PrayerStatus
} from "@mbc/api-contracts";

import type { NotificationIntent } from "../notifications/notification_intent_copy.js";
import type { FeatureSwitches } from "../settings/feature_switches.js";
import {
  prayerCreateAudit,
  prayerDeleteAudit,
  prayerModerationAudit,
  type PrayerModerationAction
} from "./prayer_audit.js";
import {
  prayerApprovalIntent,
  prayerApprovalNotification
} from "./prayer_notification.js";
import type {
  PrayerRepository,
  PrayerRequestCreateRecord
} from "./prayer.repository.js";

/**
 * Prayer changes are audited here, in the change's transaction: the
 * repository records the row this service builds, so a failed audit undoes
 * the change and the request can be retried. An approval that asks for the
 * prayer update push queues it in the same transaction (the notification
 * outbox).
 *
 * The prayer switch (`features.prayerEnabled`) guards what members and
 * guests write, a new request (`create`); reads and admin moderation do not
 * depend on it.
 */
export class PrayerService {
  constructor(
    private readonly repository: PrayerRepository,
    private readonly featureSwitches: FeatureSwitches
  ) {}

  listVisible(query: PrayerRequestListQuery) {
    return this.repository.listVisible(query);
  }

  listByAuthor(authorUserId: string, query: MemberPrayerRequestListQuery) {
    return this.repository.listByAuthor(authorUserId, query);
  }

  listSharedForMember(
    memberGroupId: string | null | undefined,
    query: MemberSharedPrayerRequestListQuery
  ) {
    return this.repository.listSharedForMember({
      ...query,
      groupId: memberGroupId ?? undefined
    });
  }

  listAdmin(query: Parameters<PrayerRepository["listAdmin"]>[0]) {
    return this.repository.listAdmin(query);
  }

  countAdminByStatus(status: PrayerStatus) {
    return this.repository.countAdminByStatus(status);
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  async create(
    input: PrayerRequestCreateRequest,
    authorUserId?: string | null
  ) {
    await this.featureSwitches.assertEnabled("prayer");
    const actorUserId = authorUserId ?? null;
    return this.repository.create(
      normalizeCreateInput({ ...input, authorUserId: actorUserId }),
      (created) => prayerCreateAudit(actorUserId, created)
    );
  }

  moderate(
    id: string,
    input: AdminPrayerRequestUpdateRequest,
    moderatedByAdminUserId: string | null
  ) {
    return this.moderateAs(
      "prayer_request.moderate",
      id,
      input,
      moderatedByAdminUserId
    );
  }

  // The audit row records whether the approval asked for the prayer update
  // push, and the approval queues it in its transaction; the route sends it
  // once the approval committed.
  approve(
    id: string,
    input: AdminPrayerRequestApproveRequest,
    moderatedByAdminUserId: string | null
  ) {
    const { notifyApp, ...approval } = input;
    return this.moderateAs(
      "prayer_request.approve",
      id,
      { ...approval, status: "approved" },
      moderatedByAdminUserId,
      (approved) => prayerApprovalNotification(notifyApp, approved),
      (approved) => prayerApprovalIntent(notifyApp, approved)
    );
  }

  hide(
    id: string,
    moderationNote: string,
    moderatedByAdminUserId: string | null
  ) {
    return this.moderateAs(
      "prayer_request.hide",
      id,
      { status: "hidden", moderationNote },
      moderatedByAdminUserId
    );
  }

  archive(id: string, moderatedByAdminUserId: string | null) {
    return this.moderateAs(
      "prayer_request.archive",
      id,
      { status: "archived" },
      moderatedByAdminUserId
    );
  }

  delete(id: string, adminUserId: string | null) {
    return this.repository.delete(id, (deleted) =>
      prayerDeleteAudit(adminUserId, deleted)
    );
  }

  private moderateAs(
    action: PrayerModerationAction,
    id: string,
    input: AdminPrayerRequestUpdateRequest,
    moderatedByAdminUserId: string | null,
    notification?: (after: AdminPrayerRequest) => unknown,
    notify?: (after: AdminPrayerRequest) => NotificationIntent | null
  ) {
    return this.repository.updateAdmin(
      id,
      { ...normalizeAdminUpdateInput(input), moderatedByAdminUserId },
      (change) =>
        prayerModerationAudit(
          action,
          moderatedByAdminUserId,
          change,
          notification?.(change.after)
        ),
      notify && ((change) => notify(change.after))
    );
  }
}

function normalizeCreateInput(
  input: PrayerRequestCreateRecord
): PrayerRequestCreateRecord {
  return {
    ...input,
    authorUserId: input.authorUserId ?? null,
    visibility: input.visibility ?? "private",
    groupId: input.visibility === "group" ? input.groupId ?? null : null,
    submitterName: input.submitterName ?? "",
    submitterEmail: input.submitterEmail ?? null
  };
}

function normalizeAdminUpdateInput(
  input: AdminPrayerRequestUpdateRequest
): AdminPrayerRequestUpdateRequest {
  return {
    ...input,
    groupId:
      input.visibility && input.visibility !== "group" ? null : input.groupId
  };
}

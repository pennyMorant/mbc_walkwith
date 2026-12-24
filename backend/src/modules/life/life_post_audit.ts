import type { LifePost } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import { isWeeklyBulletinPost } from "../notifications/notification_messages.js";

export type LifePostChangeAction =
  | "life_post.update"
  | "life_post.submit_review"
  | "life_post.return_draft"
  | "life_post.archive"
  | "life_post.unpublish";

/**
 * The audit rows of Life post changes. The repository writes each in the
 * change's transaction, so it commits or rolls back with the change. The
 * before snapshot is the post the change was checked against: the
 * repository applies the change only while the post still has that
 * revision.
 */
export function lifePostCreateAudit(
  actorUserId: string | null,
  post: LifePost
): AuditLogInput {
  return {
    actorUserId,
    action: "life_post.create",
    resourceType: "life_post",
    resourceId: post.id,
    afterJson: post
  };
}

export function lifePostChangeAudit(
  action: LifePostChangeAction,
  actorUserId: string | null,
  before: LifePost,
  after: LifePost
): AuditLogInput {
  return {
    actorUserId,
    action,
    resourceType: "life_post",
    resourceId: after.id,
    beforeJson: before,
    afterJson: after
  };
}

/**
 * A publish's row records whether it asked for the App notification, not
 * what the send did: delivery results live in the notification delivery
 * task and the logs.
 */
export function lifePostPublishAudit(
  actorUserId: string | null,
  notifyApp: boolean,
  before: LifePost,
  after: LifePost
): AuditLogInput {
  return {
    actorUserId,
    action: "life_post.publish",
    resourceType: "life_post",
    resourceId: after.id,
    beforeJson: before,
    afterJson: {
      post: after,
      notification: notifyApp
        ? {
            requested: true,
            type: isWeeklyBulletinPost(after)
              ? "weekly_bulletin_published"
              : "life_post_published"
          }
        : { requested: false }
    }
  };
}

export function lifePostDeleteAudit(
  actorUserId: string | null,
  deleted: LifePost
): AuditLogInput {
  return {
    actorUserId,
    action: "life_post.delete",
    resourceType: "life_post",
    resourceId: deleted.id,
    beforeJson: deleted
  };
}

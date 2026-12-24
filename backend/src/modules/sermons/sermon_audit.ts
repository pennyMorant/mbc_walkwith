import type {
  Sermon,
  SermonAudioCleanupTask,
  SermonStatus
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

export type SermonStatusChange = "needs_review" | "draft" | "failed";

export type SermonChangeAction =
  | "sermon.import_local_package"
  | "sermon.archive"
  | "sermon.upload_audio"
  | "sermon.remove_audio"
  | ReturnType<typeof sermonStatusAction>;

/**
 * The audit rows of sermon changes. The repository writes each in the
 * change's transaction, so it commits or rolls back with the change. The
 * before snapshot is the sermon the change was checked against: the
 * repository applies the change only while the sermon still has that
 * revision.
 */
export function sermonDraftAudit(
  actorUserId: string | null,
  sermon: Sermon
): AuditLogInput {
  return {
    actorUserId,
    action: "sermon.create_local_draft",
    resourceType: "sermon",
    resourceId: sermon.id,
    afterJson: sermon
  };
}

/**
 * Whether the change from beforeStatus to after published the sermon. Its
 * audit row records the publish notification as requested, and the route
 * sends it once the change committed.
 */
export function publishesSermon(beforeStatus: SermonStatus, after: Sermon) {
  return beforeStatus !== "published" && after.status === "published";
}

// An edit that publishes is audited as sermon.publish with the notification
// it requested, as the dedicated publish is.
export function sermonUpdateAudit(
  actorUserId: string | null,
  before: Sermon,
  after: Sermon
): AuditLogInput {
  const published = publishesSermon(before.status, after);
  return {
    actorUserId,
    action: published ? "sermon.publish" : "sermon.update",
    resourceType: "sermon",
    resourceId: after.id,
    beforeJson: before,
    afterJson: published
      ? { sermon: after, notification: { requested: true } }
      : after
  };
}

export function sermonPublishAudit(
  actorUserId: string | null,
  before: Sermon,
  after: Sermon
): AuditLogInput {
  return {
    actorUserId,
    action: "sermon.publish",
    resourceType: "sermon",
    resourceId: after.id,
    beforeJson: before,
    afterJson: {
      sermon: after,
      notification: { requested: publishesSermon(before.status, after) }
    }
  };
}

export function sermonChangeAudit(
  action: SermonChangeAction,
  actorUserId: string | null,
  before: Sermon,
  after: Sermon
): AuditLogInput {
  return {
    actorUserId,
    action,
    resourceType: "sermon",
    resourceId: after.id,
    beforeJson: before,
    afterJson: after
  };
}

export function sermonDeleteAudit(
  actorUserId: string | null,
  deleted: Sermon
): AuditLogInput {
  return {
    actorUserId,
    action: "sermon.delete",
    resourceType: "sermon",
    resourceId: deleted.id,
    beforeJson: deleted
  };
}

export function sermonStatusAction(status: SermonStatusChange) {
  if (status === "needs_review") {
    return "sermon.submit_review" as const;
  }
  if (status === "draft") {
    return "sermon.return_draft" as const;
  }
  return "sermon.mark_failed" as const;
}

/**
 * An admin's retry of an audio cleanup task. The rows hold the task
 * without its storage path, which never leaves the backend.
 */
export function sermonAudioCleanupRetryAudit(
  actorUserId: string | null,
  before: SermonAudioCleanupTask & { storagePath?: string },
  after: SermonAudioCleanupTask & { storagePath?: string }
): AuditLogInput {
  return {
    actorUserId,
    action: "sermon.audio_cleanup.retry",
    resourceType: "sermon_audio_cleanup_task",
    resourceId: after.id,
    beforeJson: withoutStoragePath(before),
    afterJson: withoutStoragePath(after)
  };
}

function withoutStoragePath(
  task: SermonAudioCleanupTask & { storagePath?: string }
): SermonAudioCleanupTask {
  const { storagePath: _storagePath, ...publicTask } = task;
  return publicTask;
}

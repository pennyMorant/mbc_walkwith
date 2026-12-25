import type { MediaAsset, MediaCleanupTask } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { MediaAssetChange } from "./media.repository.js";

// The audit rows of media changes, written in the change's transaction. No
// row holds an object's storage key.

export function mediaUploadAudit(
  actorUserId: string | null,
  asset: MediaAsset
): AuditLogInput {
  return {
    actorUserId,
    action: "media.upload",
    resourceType: "media_asset",
    resourceId: asset.id,
    afterJson: asset
  };
}

export function mediaUpdateAudit(
  actorUserId: string | null,
  { before, after }: MediaAssetChange
): AuditLogInput {
  return {
    actorUserId,
    action: "media.update",
    resourceType: "media_asset",
    resourceId: after.id,
    beforeJson: before,
    afterJson: after
  };
}

export function mediaCleanupRetryAudit(
  actorUserId: string | null,
  before: Omit<MediaCleanupTask, "retryable">,
  after: MediaCleanupTask
): AuditLogInput {
  return {
    actorUserId,
    action: "media.cleanup.retry",
    resourceType: "media_cleanup_task",
    resourceId: after.id,
    beforeJson: before,
    afterJson: after
  };
}

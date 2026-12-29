import type { MediaAsset } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { MediaService } from "../media/media.service.js";

/**
 * Stores an image an admin uploads for a Life post as an approved public
 * media asset, audited in the same transaction as a Life post image. The same upload sent
 * again returns the first one's asset.
 */
export function uploadLifePostImage(
  mediaService: MediaService,
  file: {
    clientRequestId: string;
    previewBytes: number;
    buffer: Buffer;
    fileName: string;
    mimeType: string;
  },
  actorUserId: string | null
): Promise<MediaAsset> {
  return mediaService.storeImage(
    {
      ...file,
      kind: "image",
      visibility: "public",
      consentStatus: "approved",
      altText: "",
      caption: "",
      copyrightSource: null
    },
    (image) => lifePostImageUploadAudit(actorUserId, image)
  );
}

export function lifePostImageUploadAudit(
  actorUserId: string | null,
  image: MediaAsset
): AuditLogInput {
  return {
    actorUserId,
    action: "life_post.upload_image",
    resourceType: "life_post_image",
    resourceId: image.id,
    afterJson: image
  };
}

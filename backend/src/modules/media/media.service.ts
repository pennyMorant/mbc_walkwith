import type {
  MediaAsset,
  MediaAssetListQuery,
  MediaAssetUpdateRequest,
  MediaAssetUploadMetadata
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  type ClientRequest,
  type ClientRequestResult,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { withoutImageMetadata } from "./image_metadata.js";
import { mediaUpdateAudit, mediaUploadAudit } from "./media_audit.js";
import type { MediaAssetChange, MediaRepository } from "./media.repository.js";
import type { MediaStorageService } from "./media-storage.service.js";
import type { MediaCleanupService } from "./media_cleanup.service.js";
import {
  mediaAssetNotFound,
  mediaAssetStateChanged,
  mediaImageInvalid,
  mediaImageTooLarge,
  mediaImageUnsupportedType,
  mediaReferenceInvalid,
  mediaUploadRequestConflict
} from "./media.errors.js";
import type { MediaReferenceValidator } from "./media_reference.validator.js";
import { mediaUploadClientRequest } from "./media_upload_request.js";

const imageMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

export type UploadMediaImageInput = MediaAssetUploadMetadata & {
  fileName: string;
  mimeType: string;
  /** The image, then its small copy: the last previewBytes bytes. */
  buffer: Buffer;
};

export class MediaService implements MediaReferenceValidator {
  constructor(
    private readonly repository: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly cleanupService: MediaCleanupService
  ) {}

  /** An admin's upload to the media library. */
  uploadImage(input: UploadMediaImageInput, actorUserId: string | null) {
    return this.storeImage(input, (asset) =>
      mediaUploadAudit(actorUserId, asset)
    );
  }

  /**
   * An upload's asset. Its clientRequestId makes it idempotent: the same
   * file and details again return the asset the first upload created, as it
   * is now, without storing, writing or auditing; the same id with another
   * file or other details is refused with idempotency_conflict.
   */
  async storeImage(
    input: UploadMediaImageInput,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<MediaAsset> {
    const mimeType = input.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
    const imageEnd = input.buffer.length - input.previewBytes;
    const image = input.buffer.subarray(0, Math.max(imageEnd, 0));
    const preview = input.buffer.subarray(Math.max(imageEnd, 0));
    validateImage(image, mimeType);
    if (preview.length > 0) validateImage(preview, mimeType);
    const upload = { ...input, mimeType };
    const submission = mediaUploadClientRequest(upload);
    const result =
      (await this.repository.findEarlierUpload(submission.id)) ??
      (await this.storeAndCreate(
        upload,
        {
          image: withoutImageMetadata(image, mimeType),
          preview:
            preview.length > 0 ? withoutImageMetadata(preview, mimeType) : null
        },
        submission,
        audit
      ));
    return settleClientRequest(result, submission, (earlier) =>
      mediaUploadRequestConflict(earlier.id)
    );
  }

  /**
   * Stores the file, then creates its asset with the audit row in one
   * transaction. The object has its own key, whose cleanup task is there
   * before it and is removed by the transaction. When the store fails, the
   * transaction rolls back, or it finds that a copy of this upload created
   * the asset meanwhile, this object is deleted; the copy's object has
   * another key. The same goes for the small copy, which only a public image
   * has.
   */
  private async storeAndCreate(
    input: UploadMediaImageInput,
    content: { image: Buffer; preview: Buffer | null },
    submission: ClientRequest,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<ClientRequestResult<MediaAsset>> {
    const id = randomUUID();
    const object = {
      id,
      kind: "image" as const,
      publicAccess: isPubliclyAccessible(
        input.visibility,
        input.consentStatus
      ),
      mimeType: input.mimeType
    };
    const planned = this.storage.plan(object);
    const schedule = (storageKey: string) =>
      this.cleanupService.schedule({
        mediaAssetId: id,
        storageKey,
        reason: "unbound_upload"
      });
    const cleanupTask = await schedule(planned.storageKey);
    const plannedPreview =
      content.preview && object.publicAccess
        ? this.storage.plan({ ...object, preview: true })
        : null;
    const previewCleanupTask =
      plannedPreview && (await schedule(plannedPreview.storageKey));
    const discard = async () => {
      await this.cleanupService.discardUnbound(id, planned.storageKey);
      if (plannedPreview) {
        await this.cleanupService.discardUnbound(id, plannedPreview.storageKey);
      }
    };
    let result: ClientRequestResult<MediaAsset>;
    try {
      const { mimeType } = input;
      // At once, so that both fit in the time a candidate waits. Both have
      // ended before a failure discards them.
      const puts = await Promise.allSettled([
        this.storage.put(planned.storageKey, {
          mimeType,
          buffer: content.image
        }),
        ...(plannedPreview && content.preview
          ? [
              this.storage.put(plannedPreview.storageKey, {
                mimeType,
                buffer: content.preview
              })
            ]
          : [])
      ]);
      for (const put of puts) {
        if (put.status === "rejected") throw put.reason;
      }
      result = await this.repository.create(
        {
          id,
          kind: "image",
          visibility: input.visibility,
          consentStatus: input.consentStatus,
          storageKey: planned.storageKey,
          url: planned.publicUrl,
          previewUrl: plannedPreview?.publicUrl ?? null,
          ...(plannedPreview && previewCleanupTask
            ? {
                preview: {
                  storageKey: plannedPreview.storageKey,
                  cleanupTaskId: previewCleanupTask.id
                }
              }
            : {}),
          originalFileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: content.image.length,
          width: null,
          height: null,
          focalX: 50,
          focalY: 50,
          altText: input.altText,
          caption: input.caption,
          copyrightSource: input.copyrightSource
        },
        submission,
        cleanupTask.id,
        audit
      );
    } catch (error) {
      await discard();
      throw error;
    }
    if (result.status === "earlier") {
      await discard();
    }
    return result;
  }

  list(query: MediaAssetListQuery) {
    return this.repository.list(query);
  }

  async getById(id: string) {
    const asset = await this.repository.getById(id);
    if (!asset) {
      throw mediaAssetNotFound(id);
    }
    return asset;
  }

  async findPublicById(id: string) {
    const asset = await this.repository.getById(id);
    if (
      !asset ||
      asset.visibility !== "public" ||
      asset.consentStatus !== "approved" ||
      !asset.url
    ) {
      return null;
    }
    return asset;
  }

  async findPublicByIds(ids: string[]) {
    const assets = await this.repository.getByIds(ids);
    return new Map(
      assets
        .filter(
          (asset) =>
            asset.visibility === "public" &&
            asset.consentStatus === "approved" &&
            Boolean(asset.url)
        )
        .map((asset) => [asset.id, asset])
    );
  }

  async assertPublicImageReference(mediaId: string) {
    const asset = await this.findPublicById(mediaId);
    if (!asset || asset.kind !== "image") {
      throw mediaReferenceInvalid(mediaId);
    }
  }

  /**
   * An admin's change. One that opens or closes public access also moves the
   * object: copied before the transaction, deleted from its old place after
   * it. The repository applies the change only while the asset still has the
   * consent and object this plan was made for. An image that stops being
   * public loses its small copy; public again, lists show the image itself.
   */
  async update(
    id: string,
    input: MediaAssetUpdateRequest,
    actorUserId: string | null
  ) {
    const audit = (change: MediaAssetChange) =>
      mediaUpdateAudit(actorUserId, change);
    const before = await this.getById(id);
    const consentStatus = input.consentStatus ?? before.consentStatus;
    const wasPublic = isPubliclyAccessible(
      before.visibility,
      before.consentStatus
    );
    const willBePublic = isPubliclyAccessible(
      before.visibility,
      consentStatus
    );
    const storageKey = await this.repository.getStorageKey(id);
    if (!storageKey) {
      throw mediaAssetNotFound(id);
    }
    const read = { storageKey, consentStatus: before.consentStatus };
    const expected = input.consentStatus === undefined ? null : read;
    if (wasPublic === willBePublic) {
      const asset = await this.repository.update(id, input, expected, audit);
      if (!asset) throw await this.changedOrMissing(id);
      return asset;
    }

    const previewStorageKey = willBePublic
      ? null
      : await this.repository.getPreviewStorageKey(id);
    const relocationInput = {
      id: before.id,
      kind: before.kind,
      mimeType: before.mimeType,
      publicAccess: willBePublic
    };
    const relocation = this.storage.planRelocation(
      storageKey,
      relocationInput
    );
    if (!relocation.requiresCopy) {
      const asset = await this.repository.update(
        id,
        {
          ...input,
          storageKey: relocation.storageKey,
          url: relocation.publicUrl,
          dropPreview: !willBePublic
        },
        expected,
        audit
      );
      if (!asset) throw await this.changedOrMissing(id);
      await this.deleteLeft(previewStorageKey);
      return asset;
    }

    const targetCleanup = await this.cleanupService.schedule({
      mediaAssetId: id,
      storageKey: relocation.storageKey,
      reason: "unbound_upload"
    });
    let asset: MediaAsset | null;
    try {
      await this.storage.copyRelocation(relocation, relocationInput);
      asset = await this.repository.relocate(
        id,
        {
          ...input,
          storageKey: relocation.storageKey,
          url: relocation.publicUrl,
          dropPreview: !willBePublic
        },
        {
          targetCleanupTaskId: targetCleanup.id,
          targetStorageKey: relocation.storageKey
        },
        read,
        audit
      );
    } catch (error) {
      await this.cleanupService.discardUnbound(id, relocation.storageKey);
      throw error;
    }
    if (!asset) {
      await this.cleanupService.discardUnbound(id, relocation.storageKey);
      throw await this.changedOrMissing(id);
    }
    await this.deleteLeft(relocation.sourceStorageKey);
    await this.deleteLeft(previewStorageKey);
    return asset;
  }

  private async deleteLeft(storageKey: string | null) {
    if (storageKey) {
      await this.cleanupService.processBestEffort(storageKey, "relocated_source");
    }
  }

  private async changedOrMissing(id: string) {
    return (await this.repository.getById(id))
      ? mediaAssetStateChanged(id)
      : mediaAssetNotFound(id);
  }

  async readPublic(id: string, size: "full" | "preview" = "full") {
    const asset = await this.getById(id);
    if (
      asset.visibility !== "public" ||
      asset.consentStatus !== "approved"
    ) {
      throw mediaAssetNotFound(id);
    }
    const storageKey =
      size === "preview"
        ? await this.repository.getPreviewStorageKey(id)
        : await this.repository.getStorageKey(id);
    if (!storageKey) {
      throw mediaAssetNotFound(id);
    }
    const object = await this.storage.read(storageKey);
    if (!object) {
      throw mediaAssetNotFound(id);
    }
    return { asset, ...object };
  }
}

function isPubliclyAccessible(
  visibility: MediaAsset["visibility"],
  consentStatus: MediaAsset["consentStatus"]
) {
  return visibility === "public" && consentStatus === "approved";
}

function validateImage(buffer: Buffer, mimeType: string) {
  if (!imageMimeTypes.has(mimeType)) {
    throw mediaImageUnsupportedType(mimeType);
  }
  if (buffer.length === 0 || !isImageOfType(buffer, mimeType)) {
    throw mediaImageInvalid();
  }
  if (buffer.length > 12 * 1024 * 1024) {
    throw mediaImageTooLarge(buffer.length);
  }
}

/** Whether the bytes start as an image of this type does. */
export function isImageOfType(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8;
  }
  if (mimeType === "image/png") {
    return buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }
  if (mimeType === "image/gif") {
    const signature = buffer.subarray(0, 6).toString("ascii");
    return signature === "GIF87a" || signature === "GIF89a";
  }
  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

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
  "image/gif",
  "image/avif"
]);

export type UploadMediaImageInput = MediaAssetUploadMetadata & {
  fileName: string;
  mimeType: string;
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
    validateImage(input.buffer, mimeType);
    const upload = { ...input, mimeType };
    const submission = mediaUploadClientRequest(upload);
    const result =
      (await this.repository.findEarlierUpload(submission.id)) ??
      (await this.storeAndCreate(upload, submission, audit));
    return settleClientRequest(result, submission, (earlier) =>
      mediaUploadRequestConflict(earlier.id)
    );
  }

  /**
   * Stores the file, then creates its asset with the audit row in one
   * transaction. The object exists first, under its own key and a cleanup
   * task the transaction removes. When the transaction rolls back, or finds
   * that a copy of this upload created the asset meanwhile, this object is
   * deleted; the copy's object has another key.
   */
  private async storeAndCreate(
    input: UploadMediaImageInput,
    submission: ClientRequest,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<ClientRequestResult<MediaAsset>> {
    const id = randomUUID();
    const stored = await this.storage.put({
      id,
      kind: "image",
      publicAccess: isPubliclyAccessible(
        input.visibility,
        input.consentStatus
      ),
      fileName: input.fileName,
      mimeType: input.mimeType,
      buffer: input.buffer
    });
    let cleanupTask;
    try {
      cleanupTask = await this.cleanupService.schedule({
        mediaAssetId: id,
        storageKey: stored.storageKey,
        reason: "unbound_upload"
      });
    } catch (error) {
      await this.storage.delete(stored.storageKey).catch(() => undefined);
      throw error;
    }
    let result: ClientRequestResult<MediaAsset>;
    try {
      result = await this.repository.create(
        {
          id,
          kind: "image",
          visibility: input.visibility,
          consentStatus: input.consentStatus,
          storageKey: stored.storageKey,
          url: stored.publicUrl,
          originalFileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.buffer.length,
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
      await this.cleanupService.processBestEffort(
        stored.storageKey,
        "unbound_upload"
      );
      throw error;
    }
    if (result.status === "earlier") {
      await this.cleanupService.processBestEffort(
        stored.storageKey,
        "unbound_upload"
      );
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
   * consent and object this plan was made for.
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
    const expected =
      input.consentStatus === undefined
        ? null
        : { storageKey, consentStatus: before.consentStatus };
    if (wasPublic === willBePublic) {
      const asset = await this.repository.update(id, input, expected, audit);
      if (!asset) throw await this.changedOrMissing(id);
      return asset;
    }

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
          url: relocation.publicUrl
        },
        expected,
        audit
      );
      if (!asset) throw await this.changedOrMissing(id);
      return asset;
    }

    const targetCleanup = await this.cleanupService.schedule({
      mediaAssetId: id,
      storageKey: relocation.storageKey,
      reason: "unbound_upload"
    });
    try {
      await this.storage.copyRelocation(relocation, relocationInput);
    } catch (error) {
      await this.cleanupService.processBestEffort(
        relocation.storageKey,
        "unbound_upload"
      );
      throw error;
    }

    let asset: MediaAsset | null;
    try {
      asset = await this.repository.relocate(
        id,
        {
          ...input,
          storageKey: relocation.storageKey,
          url: relocation.publicUrl
        },
        {
          targetCleanupTaskId: targetCleanup.id,
          targetStorageKey: relocation.storageKey,
          sourceStorageKey: relocation.sourceStorageKey
        },
        audit
      );
    } catch (error) {
      await this.cleanupService.processBestEffort(
        relocation.storageKey,
        "unbound_upload"
      );
      throw error;
    }
    if (!asset) {
      await this.cleanupService.processBestEffort(
        relocation.storageKey,
        "unbound_upload"
      );
      throw await this.changedOrMissing(id);
    }
    await this.cleanupService.processBestEffort(
      relocation.sourceStorageKey,
      "relocated_source"
    );
    return asset;
  }

  private async changedOrMissing(id: string) {
    return (await this.repository.getById(id))
      ? mediaAssetStateChanged(id)
      : mediaAssetNotFound(id);
  }

  async readPublic(id: string) {
    const asset = await this.getById(id);
    if (
      asset.visibility !== "public" ||
      asset.consentStatus !== "approved"
    ) {
      throw mediaAssetNotFound(id);
    }
    const storageKey = await this.repository.getStorageKey(id);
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
  if (buffer.length === 0 || !matchesImageSignature(buffer, mimeType)) {
    throw mediaImageInvalid();
  }
  if (buffer.length > 12 * 1024 * 1024) {
    throw mediaImageTooLarge(buffer.length);
  }
}

function matchesImageSignature(buffer: Buffer, mimeType: string) {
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
  if (mimeType === "image/avif") {
    return buffer.subarray(4, 12).toString("ascii").includes("ftypavif");
  }
  return false;
}

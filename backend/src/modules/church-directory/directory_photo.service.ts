import { randomUUID } from "node:crypto";

import { directoryPhotoMaxBytes } from "@mbc/api-contracts";

import { withoutImageMetadata } from "../media/image_metadata.js";
import type { MediaStorageService } from "../media/media-storage.service.js";
import type { MediaCleanupService } from "../media/media_cleanup.service.js";
import { isImageOfType } from "../media/media.service.js";
import {
  directoryEntryNotFound,
  directoryPhotoInvalid
} from "./church_directory_errors.js";
import type {
  ChurchDirectoryRepository,
  DirectoryAudit,
  DirectoryPhotoOwner,
  LeftPhoto
} from "./church_directory.repository.js";

const photoMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * The directory's photos: private objects no address leads to, kept out of
 * the media library, where every editor could browse them.
 */
export class DirectoryPhotoService {
  constructor(
    private readonly repository: ChurchDirectoryRepository,
    private readonly storage: MediaStorageService,
    private readonly cleanup: MediaCleanupService
  ) {}

  /**
   * Stores the photo without what the camera wrote in it, then binds it in
   * place of the earlier one. Its cleanup task is there first, so a photo
   * that is never bound does not stay.
   */
  async save(
    owner: DirectoryPhotoOwner,
    image: { mimeType: string; buffer: Buffer },
    audit: DirectoryAudit
  ) {
    const mimeType = image.mimeType.split(";")[0]!.trim().toLowerCase();
    if (
      !photoMimeTypes.has(mimeType) ||
      image.buffer.length > directoryPhotoMaxBytes ||
      !isImageOfType(image.buffer, mimeType)
    ) {
      throw directoryPhotoInvalid();
    }
    const id = randomUUID();
    const { storageKey } = this.storage.plan({
      id,
      kind: "image",
      publicAccess: false,
      mimeType
    });
    const task = await this.cleanup.schedule({
      mediaAssetId: id,
      storageKey,
      reason: "unbound_upload"
    });
    let left: LeftPhoto[] | null = null;
    try {
      await this.storage.put(storageKey, {
        mimeType,
        buffer: withoutImageMetadata(image.buffer, mimeType)
      });
      left = await this.repository.savePhoto(
        { ...owner, id, storageKey, mimeType },
        task.id,
        audit
      );
    } finally {
      if (!left) await this.cleanup.discardUnbound(id, storageKey);
    }
    if (!left) throw directoryEntryNotFound();
    await this.deleteLeft(left);
  }

  async read(photoId: string) {
    const photo = await this.repository.findPhoto(photoId);
    const object = photo && (await this.storage.read(photo.storageKey));
    if (!photo || !object) throw directoryEntryNotFound();
    return { mimeType: photo.mimeType, ...object };
  }

  /** At once; what fails stays with its task for the retries. */
  async deleteLeft(photos: LeftPhoto[]) {
    for (const { storageKey } of photos) {
      await this.cleanup.processBestEffort(storageKey, "relocated_source");
    }
  }
}

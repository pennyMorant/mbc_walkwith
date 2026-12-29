import type {
  MediaAsset,
  MediaAssetListQuery
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult,
  EarlierClientRequest
} from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import { isAsExpected } from "./media.repository.js";
import type {
  CreateMediaAssetInput,
  ExpectedMediaPlacement,
  MediaAssetChange,
  MediaRepository,
  RelocateMediaAssetLifecycle,
  UpdateMediaAssetRecordInput
} from "./media.repository.js";
import { InMemoryMediaCleanupRepository } from "./in_memory_media_cleanup.repository.js";

type StoredMediaAsset = MediaAsset & {
  storageKey: string;
  previewStorageKey: string | null;
};

/** The in-memory media repositories, sharing one cleanup task store. */
export function inMemoryMediaRepositories(audit: AuditLogWriter) {
  const mediaCleanupRepository = new InMemoryMediaCleanupRepository(audit);
  return {
    mediaRepository: new InMemoryMediaRepository(audit, mediaCleanupRepository),
    mediaCleanupRepository
  };
}

export class InMemoryMediaRepository implements MediaRepository {
  private readonly assets = new Map<string, StoredMediaAsset>();
  // The unique index on media_assets.client_request_id.
  private readonly uploadRequests = new InMemoryClientRequests();

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly cleanupRepository: InMemoryMediaCleanupRepository
  ) {
    cleanupRepository.addBoundObjects((storageKey) =>
      [...this.assets.values()].some(
        (asset) =>
          asset.storageKey === storageKey ||
          asset.previewStorageKey === storageKey
      )
    );
  }

  async findEarlierUpload(
    clientRequestId: string
  ): Promise<EarlierClientRequest<MediaAsset> | null> {
    return this.earlierUpload(clientRequestId);
  }

  async create(
    input: CreateMediaAssetInput,
    clientRequest: ClientRequest,
    cleanupTaskId: string,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<ClientRequestResult<MediaAsset>> {
    const earlier = this.earlierUpload(clientRequest.id);
    if (earlier) {
      return earlier;
    }
    return this.inTransaction(input.id, async (writer) => {
      const asset = this.createNow(input, cleanupTaskId);
      this.uploadRequests.remember("", clientRequest, asset.id);
      await writer.record(audit(asset));
      return { status: "created" as const, value: asset };
    });
  }

  private earlierUpload(clientRequestId: string) {
    const earlier = this.uploadRequests.earlier(
      "",
      clientRequestId,
      this.assets
    );
    return earlier && { ...earlier, value: publicAsset(earlier.value) };
  }

  // Like the Postgres transaction: a failed change or audit puts back the
  // asset and the cleanup tasks it bound or scheduled.
  private inTransaction<T>(
    id: string,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    const restoreAsset = rememberEntries(this.assets, (_, key) => key === id);
    const restoreTasks = this.cleanupRepository.rememberTasks(id);
    return withDeferredAudit(this.audit, change, () => {
      restoreAsset();
      restoreTasks();
    });
  }

  private createNow(
    { preview, ...input }: CreateMediaAssetInput,
    cleanupTaskId: string
  ): MediaAsset {
    const objects = [
      { storageKey: input.storageKey, cleanupTaskId },
      ...(preview ? [preview] : [])
    ];
    for (const object of objects) {
      const bound = this.cleanupRepository.bind({
        id: object.cleanupTaskId,
        mediaAssetId: input.id,
        storageKey: object.storageKey
      });
      if (!bound) {
        throw new Error("Media cleanup candidate was not found during binding.");
      }
    }
    const timestamp = new Date().toISOString();
    const asset: StoredMediaAsset = {
      ...input,
      previewStorageKey: preview?.storageKey ?? null,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    this.assets.set(asset.id, asset);
    return publicAsset(asset);
  }

  async getById(id: string): Promise<MediaAsset | null> {
    const asset = this.assets.get(id);
    return asset ? publicAsset(asset) : null;
  }

  async getStorageKey(id: string): Promise<string | null> {
    return this.assets.get(id)?.storageKey ?? null;
  }

  async getPreviewStorageKey(id: string): Promise<string | null> {
    return this.assets.get(id)?.previewStorageKey ?? null;
  }

  async getByIds(ids: string[]): Promise<MediaAsset[]> {
    return ids.flatMap((id) => {
      const asset = this.assets.get(id);
      return asset ? [publicAsset(asset)] : [];
    });
  }

  async list(query: MediaAssetListQuery): Promise<ListPage<MediaAsset>> {
    const assets = [...this.assets.values()]
      .filter((asset) => !query.kind || asset.kind === query.kind)
      .filter(
        (asset) => !query.visibility || asset.visibility === query.visibility
      )
      .filter(
        (asset) =>
          !query.consentStatus || asset.consentStatus === query.consentStatus
      )
      .map(publicAsset);
    return pageAfterListCursor(
      assets,
      (asset) => ({ at: asset.createdAt, id: asset.id }),
      query
    );
  }

  async update(
    id: string,
    input: UpdateMediaAssetRecordInput,
    expected: ExpectedMediaPlacement | null,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null> {
    return this.inTransaction(id, async (writer) => {
      const before = this.assets.get(id);
      if (!before || (expected && !isAsExpected(before, expected))) {
        return null;
      }
      return this.applyUpdate(before, input, writer, audit);
    });
  }

  private async applyUpdate(
    asset: StoredMediaAsset,
    input: UpdateMediaAssetRecordInput,
    writer: AuditLogWriter,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset> {
    if (input.dropPreview && asset.previewStorageKey) {
      this.leaveObject(asset.id, asset.previewStorageKey);
    }
    const updated: StoredMediaAsset = {
      ...asset,
      ...(input.consentStatus === undefined
        ? {}
        : { consentStatus: input.consentStatus }),
      ...(input.focalX === undefined ? {} : { focalX: input.focalX }),
      ...(input.focalY === undefined ? {} : { focalY: input.focalY }),
      ...(input.altText === undefined ? {} : { altText: input.altText }),
      ...(input.caption === undefined ? {} : { caption: input.caption }),
      ...(input.copyrightSource === undefined
        ? {}
        : { copyrightSource: input.copyrightSource }),
      ...(input.storageKey === undefined
        ? {}
        : { storageKey: input.storageKey }),
      ...(input.url === undefined ? {} : { url: input.url }),
      ...(input.dropPreview
        ? { previewStorageKey: null, previewUrl: null }
        : {}),
      updatedAt: new Date().toISOString()
    };
    this.assets.set(asset.id, updated);
    const after = publicAsset(updated);
    await writer.record(audit({ before: publicAsset(asset), after }));
    return after;
  }

  async relocate(
    id: string,
    input: UpdateMediaAssetRecordInput,
    lifecycle: RelocateMediaAssetLifecycle,
    expected: ExpectedMediaPlacement,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null> {
    return this.inTransaction(id, async (writer) => {
      const before = this.assets.get(id);
      if (!before || !isAsExpected(before, expected)) {
        return null;
      }
      this.switchObject(before, input, lifecycle);
      return this.applyUpdate(before, input, writer, audit);
    });
  }

  // Binds the target object and schedules the source object's deletion.
  private switchObject(
    asset: StoredMediaAsset,
    input: UpdateMediaAssetRecordInput,
    lifecycle: RelocateMediaAssetLifecycle
  ) {
    if (input.storageKey !== lifecycle.targetStorageKey) {
      throw new Error("Media relocation target does not match lifecycle state.");
    }
    const bound = this.cleanupRepository.bind({
      id: lifecycle.targetCleanupTaskId,
      mediaAssetId: asset.id,
      storageKey: lifecycle.targetStorageKey
    });
    if (!bound) {
      throw new Error("Media relocation cleanup candidate was not found.");
    }
    this.leaveObject(asset.id, asset.storageKey);
  }

  private leaveObject(mediaAssetId: string, storageKey: string) {
    const scheduled = this.cleanupRepository.scheduleNow(
      { mediaAssetId, storageKey, reason: "relocated_source" },
      new Date()
    );
    if (!scheduled) {
      throw new Error("Media relocation source is already being deleted.");
    }
  }
}

function publicAsset(asset: StoredMediaAsset): MediaAsset {
  const {
    storageKey: _storageKey,
    previewStorageKey: _previewStorageKey,
    ...result
  } = asset;
  return result;
}

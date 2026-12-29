import type {
  MediaAsset,
  MediaAssetListQuery,
  MediaAssetUpdateRequest
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult,
  EarlierClientRequest
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type CreateMediaAssetInput = Omit<
  MediaAsset,
  "createdAt" | "updatedAt"
> & {
  storageKey: string;
  /** The stored small copy at previewUrl, bound with the image. */
  preview?: { storageKey: string; cleanupTaskId: string };
};

export type UpdateMediaAssetRecordInput = MediaAssetUpdateRequest & {
  storageKey?: string;
  url?: string | null;
  /** Gives up the small copy and schedules its deletion. */
  dropPreview?: boolean;
};

export type RelocateMediaAssetLifecycle = {
  targetCleanupTaskId: string;
  targetStorageKey: string;
};

export type MediaAssetChange = { before: MediaAsset; after: MediaAsset };

/** What an update was planned for; it applies only while this still holds. */
export type ExpectedMediaPlacement = {
  storageKey: string;
  consentStatus: MediaAsset["consentStatus"];
};

export function isAsExpected(
  current: ExpectedMediaPlacement,
  expected: ExpectedMediaPlacement
) {
  return (
    current.storageKey === expected.storageKey &&
    current.consentStatus === expected.consentStatus
  );
}

/** Every change records its audit row in its own transaction. */
export interface MediaRepository {
  // The asset an earlier upload with the client request id created.
  findEarlierUpload(
    clientRequestId: string
  ): Promise<EarlierClientRequest<MediaAsset> | null>;
  // Binds the stored object by removing its cleanup task. When an earlier
  // upload with the client request's id created an asset, returns that one
  // and writes nothing: the object stays unbound, with its task.
  create(
    input: CreateMediaAssetInput,
    clientRequest: ClientRequest,
    cleanupTaskId: string,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<ClientRequestResult<MediaAsset>>;
  getById(id: string): Promise<MediaAsset | null>;
  getStorageKey(id: string): Promise<string | null>;
  getPreviewStorageKey(id: string): Promise<string | null>;
  getByIds(ids: string[]): Promise<MediaAsset[]>;
  list(query: MediaAssetListQuery): Promise<ListPage<MediaAsset>>;
  // Null when the asset does not exist or is not as expected.
  update(
    id: string,
    input: UpdateMediaAssetRecordInput,
    expected: ExpectedMediaPlacement | null,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null>;
  // Null when the asset does not exist or is not as expected.
  relocate(
    id: string,
    input: UpdateMediaAssetRecordInput,
    lifecycle: RelocateMediaAssetLifecycle,
    expected: ExpectedMediaPlacement,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null>;
}

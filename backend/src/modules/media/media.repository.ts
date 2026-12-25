import type {
  MediaAsset,
  MediaAssetListQuery,
  MediaAssetUpdateRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type CreateMediaAssetInput = Omit<
  MediaAsset,
  "createdAt" | "updatedAt"
> & {
  storageKey: string;
};

export type UpdateMediaAssetRecordInput = MediaAssetUpdateRequest & {
  storageKey?: string;
  url?: string | null;
};

export type RelocateMediaAssetLifecycle = {
  targetCleanupTaskId: string;
  targetStorageKey: string;
  sourceStorageKey: string;
};

export type MediaAssetChange = { before: MediaAsset; after: MediaAsset };

/** What an update was planned for; it applies only while this still holds. */
export type ExpectedMediaPlacement = {
  storageKey: string;
  consentStatus: MediaAsset["consentStatus"];
};

/** Every change records its audit row in its own transaction. */
export interface MediaRepository {
  create(
    input: CreateMediaAssetInput,
    cleanupTaskId: string,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<MediaAsset>;
  getById(id: string): Promise<MediaAsset | null>;
  getStorageKey(id: string): Promise<string | null>;
  getByIds(ids: string[]): Promise<MediaAsset[]>;
  list(query: MediaAssetListQuery): Promise<ListPage<MediaAsset>>;
  // Null when the asset does not exist or is not as expected.
  update(
    id: string,
    input: UpdateMediaAssetRecordInput,
    expected: ExpectedMediaPlacement | null,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null>;
  // Null when the asset does not exist or no longer has the source object.
  relocate(
    id: string,
    input: UpdateMediaAssetRecordInput,
    lifecycle: RelocateMediaAssetLifecycle,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null>;
}

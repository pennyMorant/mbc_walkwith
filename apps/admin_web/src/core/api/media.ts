import {
  mediaAssetListResponseSchema,
  mediaAssetSchema,
  mediaAssetUsageListResponseSchema,
  mediaCleanupListResponseSchema,
  mediaCleanupTaskSchema,
  type MediaAssetListQuery,
  type MediaAssetListResponse,
  type MediaAssetUpdateRequest,
  type MediaAssetUsage,
  type MediaCleanupListQuery,
  type MediaCleanupListResponse,
  type MediaCleanupTask,
  type MediaAsset
} from "@mbc/api-contracts";

import { prepareImage } from "../media/prepare_image";
import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import { loadAllAdminListPages } from "./list_pages";
import { pathSegment } from "./path_segments";

/**
 * Every image a picker may offer: approved, public ones, newest first. The
 * pickers of a page share one read, until an image changes
 * (`forgetMediaImages`) or a picker's library opens and reads again.
 */
export async function listMediaImages(): Promise<MediaAsset[]> {
  if (mediaImageListRequest) return mediaImageListRequest;
  const request: Promise<MediaAsset[]> = loadAllAdminListPages((cursor) =>
    listMediaAssets({
      kind: "image",
      visibility: "public",
      consentStatus: "approved",
      ...(cursor ? { cursor } : {})
    })
  ).catch((error) => {
    // A newer read may have taken its place.
    if (mediaImageListRequest === request) mediaImageListRequest = null;
    throw error;
  });
  mediaImageListRequest = request;
  return request;
}

let mediaImageListRequest: Promise<MediaAsset[]> | null = null;

/** The images changed, or may have: the next `listMediaImages` reads again. */
export function forgetMediaImages() {
  mediaImageListRequest = null;
}

export async function listMediaAssets(
  filters: Partial<MediaAssetListQuery> = {}
): Promise<MediaAssetListResponse> {
  const params = new URLSearchParams({
    limit: String(filters.limit ?? 100)
  });
  if (filters.cursor) params.set("cursor", filters.cursor);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.visibility) params.set("visibility", filters.visibility);
  if (filters.consentStatus) {
    params.set("consentStatus", filters.consentStatus);
  }
  return apiClient.getData(
    `/admin/media?${params.toString()}`,
    mediaAssetListResponseSchema
  );
}

export async function uploadMediaImage(
  file: File,
  clientRequestId: string,
  altText = ""
): Promise<MediaAsset> {
  const image = await prepareImage(file);
  const params = new URLSearchParams({
    clientRequestId,
    previewBytes: String(image.previewBytes),
    visibility: "public",
    consentStatus: "approved",
    altText
  });
  const asset = await apiClient.uploadBinaryData(
    `/admin/media/images?${params.toString()}`,
    image.file,
    mediaAssetSchema
  );
  forgetMediaImages();
  return asset;
}

export async function updateMediaAsset(
  mediaId: string,
  input: MediaAssetUpdateRequest
): Promise<MediaAsset> {
  const asset = await apiClient.patchData(
    `/admin/media/${pathSegment(mediaId)}`,
    input,
    mediaAssetSchema
  );
  forgetMediaImages();
  return asset;
}

export async function listMediaAssetUsages(
  mediaId: string
): Promise<MediaAssetUsage[]> {
  const response = await apiClient.getData(
    `/admin/media/${pathSegment(mediaId)}/usages`,
    mediaAssetUsageListResponseSchema
  );
  return response.items;
}

export type MediaCleanupFilters = QueryWithSelectAll<
  MediaCleanupListQuery,
  "status"
>;

export async function listMediaCleanupTasks(
  filters: MediaCleanupFilters = {}
): Promise<MediaCleanupListResponse> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 50) });
  if (filters.cursor) params.set("cursor", filters.cursor);
  if (filters.status) params.set("status", filters.status);
  return apiClient.getData(
    `/admin/media/cleanup-tasks?${params.toString()}`,
    mediaCleanupListResponseSchema
  );
}

export function retryMediaCleanupTask(
  cleanupTaskId: string
): Promise<MediaCleanupTask> {
  return apiClient.postData(
    `/admin/media/cleanup-tasks/${pathSegment(cleanupTaskId)}/retry`,
    {},
    mediaCleanupTaskSchema
  );
}

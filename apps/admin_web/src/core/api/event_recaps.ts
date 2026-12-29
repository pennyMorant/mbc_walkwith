import {
  type EventRecap,
  type EventRecapPublishRequest,
  eventRecapPublishRequestSchema,
  eventRecapResponseSchema,
  type EventRecapSaveRequest,
  eventRecapSaveRequestSchema
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import { pathSegment } from "./path_segments";

const pathOf = (postId: string) =>
  `/admin/life-posts/${pathSegment(postId)}/recap`;

/** An event's recap; null while it has none. */
export async function getEventRecap(postId: string): Promise<EventRecap | null> {
  const { recap } = await apiClient.getData(
    pathOf(postId),
    eventRecapResponseSchema
  );
  return recap;
}

export async function saveEventRecap(
  postId: string,
  input: EventRecapSaveRequest
): Promise<EventRecap> {
  const { recap } = await apiClient.putData(
    pathOf(postId),
    eventRecapSaveRequestSchema.parse(input),
    eventRecapResponseSchema
  );
  return recap!;
}

export async function publishEventRecap(
  postId: string,
  input: EventRecapPublishRequest
): Promise<EventRecap> {
  const { recap } = await apiClient.postData(
    `${pathOf(postId)}/publish`,
    eventRecapPublishRequestSchema.parse(input),
    eventRecapResponseSchema
  );
  return recap!;
}

export async function unpublishEventRecap(
  postId: string,
  expectedRevision: number
): Promise<EventRecap> {
  const { recap } = await apiClient.postData(
    `${pathOf(postId)}/unpublish`,
    { expectedRevision },
    eventRecapResponseSchema
  );
  return recap!;
}

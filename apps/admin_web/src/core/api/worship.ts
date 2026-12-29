import {
  type WorshipOverview,
  worshipOverviewSchema,
  type WorshipScheduleSaveRequest,
  worshipScheduleSaveRequestSchema,
  type WorshipServiceSaveRequest,
  worshipServiceSaveRequestSchema
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import { pathSegment } from "./path_segments";

/** The weekly service: its day and time, and the video of each week. */
export function getWorship(): Promise<WorshipOverview> {
  return apiClient.getData("/admin/worship", worshipOverviewSchema);
}

export function saveWorshipSchedule(
  input: WorshipScheduleSaveRequest
): Promise<WorshipOverview> {
  return apiClient.putData(
    "/admin/worship/schedule",
    worshipScheduleSaveRequestSchema.parse(input),
    worshipOverviewSchema
  );
}

export function saveWorshipVideo(
  date: string,
  input: WorshipServiceSaveRequest
): Promise<WorshipOverview> {
  return apiClient.putData(
    `/admin/worship/services/${pathSegment(date)}`,
    worshipServiceSaveRequestSchema.parse(input),
    worshipOverviewSchema
  );
}
